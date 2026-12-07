// Data layer (cahier des charges, section 5 and F16).
// Everything is stored ON THE PHONE in localStorage, as one JSON object:
//   { version, settings: {...}, entries: { "2027-02-14": {...daily entry...}, ... } }
// Nothing is ever sent to a server.

import { sleepMinutes, addDays } from './util.js';

const KEY = 'whyamitired.v1';

const DEFAULT_STATE = {
  version: 1,
  settings: {
    consentDate: null,     // ISO date when the user accepted (F1). null = no data may be saved.
    firstName: '',
    wakeTime: '07:30',
    reminderTime: '21:30', // check-in reminder (F17)
    pinHash: null,         // optional PIN (F16), stored as a SHA-256 hash, never in clear
    pendingBedtime: null,  // { time, at } set by the "Good night" button (F3)
    stressAlertEnabled: true, // F10
    lastStressAlert: null,    // date of the last high-stress message (F10)
    dismissedSummary: null,   // Monday of the last weekly summary closed by the user (F13)
    // F17 reminders (best effort in a web app)
    checkinReminder: true,
    examReminder: true,
    examReminderTime: '21:00',
    windDown: false,
    chosenBedtime: null,      // F12, "HH:MM"
    remindersShown: { date: null, ids: [] },
    studyWork: 50,            // F9 study-break timer, minutes
    studyBreak: 10,
  },
  entries: {},
  experiments: [], // F7: { id, type, startDate, endDate, status: active|finished|stopped, source }
  exams: [],       // F9: { id, date, time, label }
  plans: [],       // M7 planner: { id, date, time, type: class|deadline|event, label }
  studyBlocks: [], // M7: { id, date, start, minutes, focus: 1..5 | null }
  challenges: [],  // M7: { id, type, startDate, status: active|done|stopped }
};

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const saved = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...saved,
      settings: { ...DEFAULT_STATE.settings, ...saved.settings },
      entries: saved.entries || {},
      experiments: saved.experiments || [],
      exams: saved.exams || [],
      plans: saved.plans || [],
      studyBlocks: saved.studyBlocks || [],
      challenges: saved.challenges || [],
    };
  } catch (e) {
    console.error('Could not read saved data', e);
    return structuredClone(DEFAULT_STATE);
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// ---------- Settings ----------
export function getSettings() {
  return { ...state.settings };
}

export function updateSettings(patch) {
  Object.assign(state.settings, patch);
  save();
}

export function hasConsent() {
  return Boolean(state.settings.consentDate);
}

// ---------- Daily entries ----------
// One entry per day. The sleep fields describe the night that ENDED that morning.
export function emptyEntry(date) {
  return {
    date,
    bedtime: null,        // "HH:MM"
    wakeTime: null,       // "HH:MM"
    sleepQuality: null,   // 1-5
    mood: null,           // 1-5
    stress: null,         // 1-5
    lastCaffeine: null,   // "HH:MM" or null (= none)
    caffeineCount: 0,
    regularMeals: null,   // true / false
    water: 0,             // glasses
    active: null,         // true / false
    social: null,         // true / false: real time with someone today
    goodThing: '',        // optional one line
    experimentAdherence: null, // 'yes' | 'partly' | 'no' when an experiment covers this day (F7)
    // M6
    phoneInBed: null,     // true / false: phone used in bed LAST NIGHT (same night as the sleep fields)
    napMinutes: 0,        // nap TODAY: 0, 20, 45 or 90 (approximate)
    sportType: '',        // e.g. 'Running' (only when active)
    sportMinutes: 0,
    note: '',             // private journal note
    energy: [],           // [{ time: 'HH:MM', level: 1 | 2 | 3 }] quick energy taps
    checkinDone: false,
  };
}

export function getEntry(date) {
  return { ...emptyEntry(date), ...(state.entries[date] || {}) };
}

export function saveEntry(entry) {
  if (!hasConsent()) throw new Error('No consent: data cannot be saved.');
  state.entries[entry.date] = { ...entry };
  save();
}

export function updateEntry(date, patch) {
  const entry = { ...getEntry(date), ...patch };
  saveEntry(entry);
  return entry;
}

export function allEntries() {
  return Object.keys(state.entries).sort().map(getEntry);
}

export function checkinCount() {
  return allEntries().filter(e => e.checkinDone).length;
}

// Quick energy tap (#8). Works without a check-in.
export function logEnergy(date, time, level) {
  const e = getEntry(date);
  return updateEntry(date, { energy: [...(e.energy || []), { time, level }] });
}

// ---------- Experiments (F7) ----------
// Only one experiment can be active. It lasts 7 days: startDate .. startDate + 6.

export function getExperiments() {
  return state.experiments.map(x => ({ ...x }));
}

// Mark experiments whose 7 days are over as finished. Call before reading the active one.
export function refreshExperiments(today) {
  let changed = false;
  for (const x of state.experiments) {
    if (x.status === 'active' && today > x.endDate) { x.status = 'finished'; changed = true; }
  }
  if (changed) save();
}

export function activeExperiment(today) {
  refreshExperiments(today);
  const x = state.experiments.find(e => e.status === 'active');
  return x ? { ...x } : null;
}

// The experiment (active or finished, not stopped) that covers a given day, if any.
export function experimentOn(date) {
  const x = state.experiments.find(e => e.status !== 'stopped' && e.startDate <= date && date <= e.endDate);
  return x ? { ...x } : null;
}

export function startExperiment(type, source, today) {
  if (activeExperiment(today)) throw new Error('An experiment is already running.');
  const exp = {
    id: Date.now().toString(36),
    type, source,
    startDate: today,
    endDate: addDays(today, 6),
    status: 'active',
  };
  state.experiments.push(exp);
  save();
  return { ...exp };
}

export function stopExperiment(id) {
  const x = state.experiments.find(e => e.id === id);
  if (x) { x.status = 'stopped'; save(); }
}

// ---------- Exams (F9) ----------
export function getExams() {
  return state.exams.map(x => ({ ...x }));
}

export function addExam({ date, time, label }) {
  state.exams.push({ id: Date.now().toString(36), date, time: time || null, label: (label || '').trim() });
  save();
}

export function removeExam(id) {
  state.exams = state.exams.filter(x => x.id !== id);
  save();
}

// ---------- Planner (M7 #12) ----------
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export function getPlans() { return state.plans.map(x => ({ ...x })); }
export function addPlan({ date, time, type, label }) {
  state.plans.push({ id: newId(), date, time: time || null, type, label: (label || '').trim() });
  save();
}
export function removePlan(id) { state.plans = state.plans.filter(x => x.id !== id); save(); }

// ---------- Study blocks (M7 #13 #14) ----------
export function getStudyBlocks() { return state.studyBlocks.map(x => ({ ...x })); }
export function addStudyBlock({ date, start, minutes }) {
  const b = { id: newId(), date, start, minutes, focus: null };
  state.studyBlocks.push(b); save();
  return { ...b };
}
export function rateStudyBlock(id, focus) {
  const b = state.studyBlocks.find(x => x.id === id);
  if (b) { b.focus = focus; save(); }
}

// ---------- Challenges (M7 #19) ----------
export function getChallenges() { return state.challenges.map(x => ({ ...x })); }
export function activeChallenge() {
  const c = state.challenges.find(x => x.status === 'active');
  return c ? { ...c } : null;
}
export function startChallenge(type, today) {
  if (activeChallenge()) throw new Error('A challenge is already running.');
  state.challenges.push({ id: newId(), type, startDate: today, status: 'active' }); save();
}
export function endChallenge(id, status) {
  const c = state.challenges.find(x => x.id === id);
  if (c) { c.status = status; save(); }
}

// ---------- Reminders already shown today (F17) ----------
export function shownReminderIds(today) {
  const r = state.settings.remindersShown;
  return r && r.date === today ? [...r.ids] : [];
}

export function markReminderShown(today, id) {
  const ids = shownReminderIds(today);
  if (!ids.includes(id)) ids.push(id);
  updateSettings({ remindersShown: { date: today, ids } });
}

// ---------- Export / delete (F16) ----------
const CSV_COLUMNS = [
  ['date', e => e.date],
  ['bedtime', e => e.bedtime],
  ['wake_time', e => e.wakeTime],
  ['sleep_minutes', e => sleepMinutes(e.bedtime, e.wakeTime)],
  ['sleep_quality', e => e.sleepQuality],
  ['mood', e => e.mood],
  ['stress', e => e.stress],
  ['last_caffeine', e => e.lastCaffeine],
  ['caffeine_count', e => e.caffeineCount],
  ['regular_meals', e => e.regularMeals],
  ['water_glasses', e => e.water],
  ['active', e => e.active],
  ['social_contact', e => e.social],
  ['experiment_adherence', e => e.experimentAdherence],
  ['phone_in_bed', e => e.phoneInBed],
  ['nap_minutes', e => e.napMinutes],
  ['sport_type', e => e.sportType],
  ['sport_minutes', e => e.sportMinutes],
  ['energy_taps', e => (e.energy || []).map(t => t.time + '=' + t.level).join(' ')],
  ['checkin_done', e => e.checkinDone],
];

function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(includeGoodThings = false) {
  const cols = includeGoodThings
    ? [...CSV_COLUMNS, ['good_thing', e => e.goodThing], ['journal_note', e => e.note]] : CSV_COLUMNS;
  const lines = [cols.map(c => c[0]).join(',')];
  for (const e of allEntries()) lines.push(cols.map(c => csvCell(c[1](e))).join(','));
  return lines.join('\n');
}

export function deleteAll() {
  localStorage.removeItem(KEY);
  sessionStorage.clear();
  state = structuredClone(DEFAULT_STATE);
}
