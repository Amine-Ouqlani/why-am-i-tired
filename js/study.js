// Milestone M7 (pure functions, unit-tested):
//   #12 planner + load warning     #13 revision hours vs sleep and stress
//   #14 focus score                #4  monthly report
//   #19 challenges                 #20 "Wrapped" semester recap

import { addDays, sleepMinutes, toMinutes } from './util.js';
import { weekStart, compareExperiment, EXPERIMENTS, byDate } from './insights.js';
import { energyCurve } from './wellbeing.js';

const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = x => Math.round(x * 10) / 10;
const hours = e => { const m = sleepMinutes(e.bedtime, e.wakeTime); return m == null ? null : m / 60; };
const meanOf = (list, get) => { const v = list.map(get).filter(x => x != null); return v.length ? r1(avg(v)) : null; };
const doneIn = (entries, from, to) => entries.filter(e => e.checkinDone && e.date >= from && e.date <= to);

// ---------- #12 Planner and load warning ----------
// plans: [{ id, date, time, type: 'class' | 'deadline' | 'event', label }]. Exams come from the exam list (F9).
export const PLAN_TYPES = {
  deadline: { icon: '📌', label: 'Deadline', weight: 1 },
  exam:     { icon: '📅', label: 'Exam', weight: 1.5 },
  class:    { icon: '🎓', label: 'Class / lab', weight: 0.25 },
  event:    { icon: '🎉', label: 'Event', weight: 0.25 },
};
export const HEAVY_LOAD = 3; // load points in 7 days that trigger the warning (e.g. 3 deadlines, or 1 exam + 2 deadlines)

export function allItems(plans, exams) {
  return [...plans, ...exams.map(x => ({ ...x, type: 'exam' }))]
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

// Load of the 7 days starting at `from`.
export function loadFor(plans, exams, from) {
  const to = addDays(from, 6);
  const items = allItems(plans, exams).filter(x => x.date >= from && x.date <= to);
  const points = items.reduce((s, x) => s + (PLAN_TYPES[x.type]?.weight ?? 0), 0);
  const count = t => items.filter(x => x.type === t).length;
  return { from, to, items, points, deadlines: count('deadline'), exams: count('exam'), heavy: points >= HEAVY_LOAD };
}

// ---------- #13 #14 Study blocks ----------
// blocks: [{ id, date, start: 'HH:MM', minutes, focus: 1..5 | null }]
export function studyWeeks(blocks, entries, thisMonday, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(thisMonday, -7 * (n - 1 - i)), to = addDays(from, 6);
    const b = blocks.filter(x => x.date >= from && x.date <= to);
    const days = doneIn(entries, from, to);
    return {
      from,
      hours: r1(b.reduce((s, x) => s + x.minutes, 0) / 60),
      sleep: meanOf(days, hours),
      stress: meanOf(days, e => e.stress),
    };
  });
}

const PARTS = [['morning', 'Morning', 5, 12], ['afternoon', 'Afternoon', 12, 18], ['evening', 'Evening', 18, 29]];
const partOf = t => { let h = toMinutes(t) / 60; if (h < 5) h += 24; return PARTS.find(p => h >= p[2] && h < p[3])[0]; };

// When do you focus best? Needs 3 rated blocks in at least 2 parts of the day.
export function focusStats(blocks, entries) {
  const rated = blocks.filter(b => b.focus != null);
  const parts = PARTS.map(([id, label]) => {
    const v = rated.filter(b => partOf(b.start) === id).map(b => b.focus);
    return { id, label, count: v.length, avg: v.length ? r1(avg(v)) : null };
  });
  const ready = parts.filter(p => p.count >= 3);
  const best = ready.length >= 2 ? [...ready].sort((a, b) => b.avg - a.avg)[0] : null;
  // Focus after a short night (< 6h30) vs a normal night.
  const map = byDate(entries);
  const split = { short: [], normal: [] };
  for (const b of rated) { const e = map[b.date]; const h = e && hours(e); if (h != null) split[h < 6.5 ? 'short' : 'normal'].push(b.focus); }
  const sleepEffect = split.short.length >= 3 && split.normal.length >= 3
    ? { short: r1(avg(split.short)), normal: r1(avg(split.normal)) } : null;
  return { rated: rated.length, average: rated.length ? r1(avg(rated.map(b => b.focus))) : null, parts, best, sleepEffect };
}

// ---------- #4 Monthly report ----------
const FACTORS = [
  { id: 'sleep7', label: 'slept 7 h or more', test: e => (hours(e) ?? 0) >= 7 },
  { id: 'noLateCaffeine', label: 'had no caffeine after 16:00', test: e => !e.lastCaffeine || toMinutes(e.lastCaffeine) < 16 * 60 },
  { id: 'active', label: 'were active', test: e => e.active === true },
  { id: 'social', label: 'spent time with someone', test: e => e.social === true },
  { id: 'meals', label: 'ate regular meals', test: e => e.regularMeals === true },
  { id: 'noPhone', label: 'kept the phone out of bed', test: e => e.phoneInBed === false },
  { id: 'water', label: 'drank 5+ glasses of water', test: e => e.water >= 5 },
];

export function monthReport(entries, blocks, month) { // month = 'YYYY-MM'
  const days = entries.filter(e => e.checkinDone && e.date.startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (days.length < 5) return { enough: false, days: days.length, month };
  const dayScore = e => e.mood - e.stress + (e.sleepQuality ?? 3);
  const ranked = [...days].sort((a, b) => dayScore(b) - dayScore(a));
  const n = Math.max(2, Math.round(days.length / 4)); // best and worst quarter
  const good = ranked.slice(0, n), bad = ranked.slice(-n);
  // Factors much more frequent on good days than on bad days.
  const share = (list, f) => list.filter(f.test).length / list.length;
  const factors = FACTORS.map(f => ({ ...f, good: share(good, f), bad: share(bad, f) }))
    .map(f => ({ id: f.id, label: f.label, good: Math.round(100 * f.good), bad: Math.round(100 * f.bad), gap: f.good - f.bad }))
    .filter(f => f.gap >= 0.3).sort((a, b) => b.gap - a.gap).slice(0, 3);
  const weeks = [...new Set(days.map(e => weekStart(e.date)))].map(w => {
    const d = days.filter(e => weekStart(e.date) === w);
    return { from: w, days: d.length, sleep: meanOf(d, hours), mood: meanOf(d, e => e.mood), stress: meanOf(d, e => e.stress) };
  });
  const studyMin = blocks.filter(b => b.date.startsWith(month)).reduce((s, b) => s + b.minutes, 0);
  return {
    enough: true, month, days: days.length,
    sleep: meanOf(days, hours), sleepQuality: meanOf(days, e => e.sleepQuality),
    mood: meanOf(days, e => e.mood), stress: meanOf(days, e => e.stress),
    activeDays: days.filter(e => e.active).length,
    sportMinutes: days.reduce((s, e) => s + (e.sportMinutes || 0), 0),
    studyHours: r1(studyMin / 60),
    bestDays: good.slice(0, 3).map(e => e.date), worstDays: bad.slice(-3).map(e => e.date),
    factors, weeks,
    goodThings: days.filter(e => e.goodThing).length,
  };
}

// ---------- #19 Challenges ----------
// A challenge lasts 7 days. Each day is "won" when the day's data meets the goal (checked automatically).
// It only tracks: it can run alongside an experiment.
export const CHALLENGES = {
  examKit:   { icon: '🎒', title: 'Exam survival kit', season: 'Before exams',
    goal: '7 h of sleep and no caffeine after 16:00', test: e => (hours(e) ?? 0) >= 7 && (!e.lastCaffeine || toMinutes(e.lastCaffeine) < 960) },
  digitalSunset: { icon: '🌅', title: 'Digital sunset', season: 'Any time',
    goal: 'No phone in bed', test: e => e.phoneInBed === false },
  hydration: { icon: '💧', title: 'Hydration week', season: 'Any time',
    goal: '6 glasses of water or more', test: e => e.water >= 6 },
  moveMore:  { icon: '🏃', title: 'Move more', season: 'Spring',
    goal: 'Be active (20 min+)', test: e => e.active === true },
  dryLate:   { icon: '☕', title: 'Dry January for late coffee', season: 'January',
    goal: 'No caffeine after 14:00', test: e => !e.lastCaffeine || toMinutes(e.lastCaffeine) < 840 },
  together:  { icon: '🤝', title: 'Together week', season: 'Winter',
    goal: 'Real time with someone', test: e => e.social === true },
};
export const CHALLENGE_WIN = 5; // days out of 7 to complete it

export function challengeProgress(ch, entries, today) {
  const def = CHALLENGES[ch.type];
  const map = byDate(entries);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(ch.startDate, i);
    const e = map[date];
    const state = date > today ? 'future' : !e || !e.checkinDone ? (date === today ? 'today' : 'missing') : def.test(e) ? 'won' : 'lost';
    return { date, state };
  });
  const won = days.filter(d => d.state === 'won').length;
  const over = today > addDays(ch.startDate, 6);
  return { days, won, over, completed: won >= CHALLENGE_WIN };
}

// ---------- #20 Wrapped ----------
export function wrapped(entries, blocks, experiments, from, to) {
  const days = doneIn(entries, from, to);
  if (days.length < 7) return { enough: false, days: days.length };
  const slept = days.map(hours).filter(h => h != null);
  const months = {};
  for (const e of days) { const m = e.date.slice(0, 7); (months[m] ||= []).push(e); }
  const monthScore = list => avg(list.map(e => e.mood - e.stress));
  const bestMonth = Object.entries(months).filter(([, l]) => l.length >= 5).sort((a, b) => monthScore(b[1]) - monthScore(a[1]))[0]?.[0] || null;
  // Best habit: the finished experiment that improved things the most.
  const map = byDate(entries);
  const results = experiments.filter(x => x.status === 'finished' && x.startDate >= from && x.startDate <= to)
    .map(x => ({ x, c: compareExperiment(x, map) })).filter(r => r.c.enough)
    .map(r => ({ title: EXPERIMENTS[r.x.type]?.title, gain: r.c.metrics.reduce((s, m) => s + (m.improved || 0), 0) }))
    .sort((a, b) => b.gain - a.gain);
  const energy = energyCurve(days);
  const studyMin = blocks.filter(b => b.date >= from && b.date <= to).reduce((s, b) => s + b.minutes, 0);
  const firstMood = meanOf(days.slice(0, 14), e => e.mood), lastMood = meanOf(days.slice(-14), e => e.mood);
  return {
    enough: true, from, to, days: days.length,
    totalSleepHours: Math.round(slept.reduce((s, h) => s + h, 0)),
    avgSleep: slept.length ? r1(avg(slept)) : null,
    goodThings: days.filter(e => e.goodThing).length,
    sportMinutes: days.reduce((s, e) => s + (e.sportMinutes || 0), 0),
    studyHours: Math.round(studyMin / 60),
    experiments: experiments.filter(x => x.status === 'finished' && x.startDate >= from && x.startDate <= to).length,
    bestHabit: results[0] && results[0].gain > 0 ? results[0].title : null,
    bestMonth,
    energyPeak: energy.best ? energy.best.label : null,
    moodChange: firstMood != null && lastMood != null && days.length >= 28 ? r1(lastMood - firstMood) : null,
  };
}

// Current semester: Sept–Jan or Feb–Jun (French academic year), clipped to today.
export function semesterRange(today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  if (m >= 9) return { from: `${y}-09-01`, to: today, label: `Autumn semester ${y}` };
  if (m === 1) return { from: `${y - 1}-09-01`, to: today, label: `Autumn semester ${y - 1}` };
  return { from: `${y}-02-01`, to: today, label: `Spring semester ${y}` };
}

