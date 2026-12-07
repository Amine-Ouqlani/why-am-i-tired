// Time-based logic for milestone M5 (pure functions, unit-tested):
// F12 bedtime calculator, F9 exam mode (exam days, study-break timer), F17 which reminders are due.

import { toMinutes, addDays } from './util.js';

// ---------- F12: bedtime calculator ----------
export const CYCLE_MIN = 90;        // a sleep cycle lasts about 90 minutes on average
export const FALL_ASLEEP_MIN = 15;  // time usually needed to fall asleep

export function minutesToHHMM(m) {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
}

// Wake 07:00 -> 6 cycles (9 h): 21:45 · 5 cycles (7 h 30): 23:15
export function bedtimeOptions(wakeTime) {
  const w = toMinutes(wakeTime);
  return [6, 5].map(cycles => ({
    cycles,
    sleepHours: cycles * CYCLE_MIN / 60,
    bedtime: minutesToHHMM(w - cycles * CYCLE_MIN - FALL_ASLEEP_MIN),
  }));
}

// ---------- Smart alarm (bedside mode) ----------
// Waking at the end of a ~90-min cycle feels easier than in the middle of one.
// The phone cannot measure sleep phases: we only count cycles from the moment you go to bed.
// Returns the wake-up moment (ms): the LAST cycle end inside the window [from, to];
// if no cycle ends in the window, the end of the window (you are never woken later than "to").
export function smartWake(startMs, from, to) {
  const start = new Date(startMs);
  const dayMs = startMs - (start.getHours() * 60 + start.getMinutes()) * 60000 - start.getSeconds() * 1000 - start.getMilliseconds();
  let fromMs = dayMs + toMinutes(from) * 60000;
  if (fromMs <= startMs) fromMs += 1440 * 60000;           // window is tomorrow morning
  let toMs = dayMs + toMinutes(to) * 60000;
  while (toMs < fromMs) toMs += 1440 * 60000;              // window may cross midnight
  let best = null;
  for (let c = 1; c <= 12; c++) {
    const t = startMs + (FALL_ASLEEP_MIN + c * CYCLE_MIN) * 60000;
    if (t >= fromMs && t <= toMs) best = { wakeMs: t, cycles: c, onCycle: true };
  }
  return best || { wakeMs: toMs, cycles: Math.floor((toMs - startMs) / 60000 / CYCLE_MIN), onCycle: false };
}

// ---------- F9: exams ----------
export const EXAM_LEAD_DAYS = 3; // the 3 days before an exam count as "exam period" (revision)

export function sortExams(exams) {
  return [...exams].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

export function upcomingExams(exams, today) {
  return sortExams(exams.filter(e => e.date >= today));
}

export function examTomorrow(exams, today) {
  return sortExams(exams.filter(e => e.date === addDays(today, 1)))[0] || null;
}

// Set of dates that belong to an exam period (each exam day + the EXAM_LEAD_DAYS days before).
export function examPeriodDays(exams) {
  const days = new Set();
  for (const e of exams) for (let i = 0; i <= EXAM_LEAD_DAYS; i++) days.add(addDays(e.date, -i));
  return days;
}

// ---------- F9: study-break timer ----------
// Computed from the start time, so it stays right even if the phone sleeps or the screen changes.
export function studyTimerState(startMs, nowMs, workMin, breakMin) {
  const work = workMin * 60000, cycle = (workMin + breakMin) * 60000;
  const elapsed = Math.max(0, nowMs - startMs);
  const inCycle = elapsed % cycle;
  const round = Math.floor(elapsed / cycle) + 1;
  return inCycle < work
    ? { phase: 'work', remainingMs: work - inCycle, round }
    : { phase: 'break', remainingMs: cycle - inCycle, round };
}

export const BREAK_TIPS = [
  'Drink a glass of water.',
  'Stand up and stretch your back and shoulders.',
  'Step outside or open a window for some fresh air.',
  'Look far away for a minute to rest your eyes.',
  'Do a minute of slow breathing.',
  'Walk around, even for two minutes.',
  'Have a healthy snack: fruit, nuts, yoghurt.',
];

// ---------- F17: reminders ----------
export const LATE_LIMIT_MIN = 180; // a reminder more than 3 h late is not shown any more
export const MAX_REMINDERS_PER_DAY = 3;

// Returns the reminders that should fire now. All arguments are plain data.
// nowMin: minutes since midnight. shownIds: ids already shown today.
export function dueReminders({ nowMin, today, settings, checkinDone, exams, shownIds = [] }) {
  const all = [];
  if (settings.checkinReminder && !checkinDone) {
    all.push({ id: 'checkin', time: settings.reminderTime,
      title: 'Your 30-second check-in', body: 'How was your day? Tap to do your check-in.' });
  }
  const exam = examTomorrow(exams, today);
  if (settings.examReminder && exam) {
    const bed = settings.chosenBedtime || bedtimeOptions(settings.wakeTime)[1].bedtime;
    all.push({ id: 'exam', time: settings.examReminderTime,
      title: `Exam tomorrow${exam.time ? ' at ' + exam.time : ''}`,
      body: `${exam.label ? exam.label + ' – ' : ''}aim to be in bed by ${bed}. Good luck!` });
  }
  if (settings.windDown && settings.chosenBedtime) {
    all.push({ id: 'winddown', time: minutesToHHMM(toMinutes(settings.chosenBedtime) - 30),
      title: 'Time to wind down', body: `Bedtime at ${settings.chosenBedtime}. Put the screens away and relax.` });
  }
  const budget = MAX_REMINDERS_PER_DAY - shownIds.length;
  return all
    .filter(r => !shownIds.includes(r.id))
    .filter(r => { const late = nowMin - toMinutes(r.time); return late >= 0 && late < LATE_LIMIT_MIN; })
    .slice(0, Math.max(0, budget));
}
