// The "intelligence" of the app: simple, transparent rules and averages. No AI.
// Cahier des charges: F5 (observation), F6 (rules R1–R7, section 4), F8 (comparison card),
// F10 (high-stress alert), F13 (weekly summary), F16 (anonymous results).
//
// Every function here is PURE: it receives the data as arguments and returns a result.
// It never reads localStorage or the page, so it can be unit-tested with Node (tests/run-tests.js).

import { addDays, daysBetween, sleepMinutes, toMinutes, parseKey } from './util.js';

export const MIN_DAYS_TOTAL = 14;  // check-ins needed before any suggestion (F5)
export const MIN_GROUP = 5;        // days needed in EACH group to compare (F6)
export const THRESHOLD = 0.7;      // minimum difference on a 1–5 scale (F6)
export const BEDTIME_SD_LIMIT = 90; // minutes, rule R2
export const MIN_COMPARE_DAYS = 4; // check-ins needed in each week to compare (F8)

// The experiments a student can run for 7 days (F7).
export const EXPERIMENTS = {
  noLateCaffeine: { title: 'No caffeine after 14:00', how: 'Your last coffee, tea or energy drink before 2 pm.' },
  fixedBedtime:   { title: 'Fixed bedtime', how: 'Go to bed at the same time (±30 min) every night.' },
  lunchBreak:     { title: 'A real lunch break', how: 'Eat a proper lunch every day, away from your screen.' },
  walk:           { title: '20-minute walk', how: 'Walk at least 20 minutes every day.' },
  earlierBed:     { title: 'Bed 30 minutes earlier', how: 'Go to bed 30 minutes earlier than usual.' },
  seeFriends:     { title: 'See friends 3 times', how: 'Spend real time with someone at least 3 times this week.' },
  water:          { title: '6+ glasses of water', how: 'Drink at least 6 glasses of water a day.' },
  noPhoneBed:     { title: 'No phone in bed', how: 'Leave your phone out of reach once you are in bed.' },
  shortNaps:      { title: 'Short naps only', how: 'If you nap, keep it under 30 minutes and before 4 pm.' },
};

// ---------- small maths helpers ----------
export const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
export const round1 = x => Math.round(x * 10) / 10;
const sleepHours = e => { const m = sleepMinutes(e.bedtime, e.wakeTime); return m == null ? null : m / 60; };

export function byDate(entries) {
  return Object.fromEntries(entries.map(e => [e.date, e]));
}

// ---------- F6: the rules ----------
// A "group rule" splits the check-in days in two groups (A = the habit we suspect, B = the others)
// and compares one outcome. worseIs says which direction is bad for the student.
const GROUP_RULES = [
  {
    id: 'R1', experiment: 'noLateCaffeine', outcome: 'sleep quality', worseIs: 'lower',
    labelA: 'with caffeine after 16:00', labelB: 'without',
    // Caffeine on day D affects the NIGHT AFTER, which is stored in the entry of day D+1.
    rows(done, map) {
      return done.map(e => {
        const next = map[addDays(e.date, 1)];
        if (!next || !next.checkinDone || next.sleepQuality == null) return null;
        return { inA: e.lastCaffeine != null && toMinutes(e.lastCaffeine) >= 16 * 60, value: next.sleepQuality };
      });
    },
  },
  {
    id: 'R3', experiment: 'lunchBreak', outcome: 'stress', worseIs: 'higher',
    labelA: 'without regular meals', labelB: 'with regular meals',
    rows: done => done.map(e => e.regularMeals == null ? null : { inA: e.regularMeals === false, value: e.stress }),
  },
  {
    id: 'R4', experiment: 'walk', outcome: 'mood', worseIs: 'lower',
    labelA: 'without physical activity', labelB: 'with activity',
    rows: done => done.map(e => e.active == null ? null : { inA: e.active === false, value: e.mood }),
  },
  {
    id: 'R5', experiment: 'earlierBed', outcome: 'mood', worseIs: 'lower',
    labelA: 'after less than 6h30 of sleep', labelB: 'after 6h30 or more',
    rows: done => done.map(e => { const h = sleepHours(e); return h == null ? null : { inA: h < 6.5, value: e.mood }; }),
  },
  {
    id: 'R6', experiment: 'seeFriends', outcome: 'mood', worseIs: 'lower',
    labelA: 'without real time with someone', labelB: 'with time with someone',
    rows: done => done.map(e => e.social == null ? null : { inA: e.social === false, value: e.mood }),
  },
  {
    id: 'R7a', experiment: 'water', outcome: 'stress', worseIs: 'higher',
    labelA: 'with fewer than 5 glasses of water', labelB: 'with 5 or more',
    rows: done => done.map(e => ({ inA: e.water < 5, value: e.stress })),
  },
  {
    id: 'R7b', experiment: 'water', outcome: 'mood', worseIs: 'lower',
    labelA: 'with fewer than 5 glasses of water', labelB: 'with 5 or more',
    rows: done => done.map(e => ({ inA: e.water < 5, value: e.mood })),
  },
  {
    // The phone question and the sleep fields describe the SAME night (both in the entry of the morning after).
    id: 'R8', experiment: 'noPhoneBed', outcome: 'sleep quality', worseIs: 'lower',
    labelA: 'after using your phone in bed', labelB: 'without',
    rows: done => done.map(e => e.phoneInBed == null ? null : { inA: e.phoneInBed === true, value: e.sleepQuality }),
  },
  {
    // A nap on day D affects the night after, stored in the entry of D+1.
    id: 'R9', experiment: 'shortNaps', outcome: 'sleep quality', worseIs: 'lower',
    labelA: 'after a nap of 45 minutes or more', labelB: 'after no nap or a short one',
    rows(done, map) {
      return done.map(e => {
        const next = map[addDays(e.date, 1)];
        if (!next || !next.checkinDone || next.sleepQuality == null) return null;
        return { inA: e.napMinutes >= 45, value: next.sleepQuality };
      });
    },
  },
];

function evaluateGroupRule(rule, done, map) {
  const rows = rule.rows(done, map).filter(r => r && r.value != null);
  const a = rows.filter(r => r.inA).map(r => r.value);
  const b = rows.filter(r => !r.inA).map(r => r.value);
  if (a.length < MIN_GROUP || b.length < MIN_GROUP) return null;
  const ma = avg(a), mb = avg(b);
  const diff = rule.worseIs === 'lower' ? mb - ma : ma - mb;
  if (diff < THRESHOLD - 1e-9) return null;
  return {
    rule: rule.id.replace(/[ab]$/, ''),
    experiment: rule.experiment,
    score: diff,
    evidence: `On the ${a.length} days ${rule.labelA}, your ${rule.outcome} was ${round1(ma)}/5. `
            + `On the ${b.length} days ${rule.labelB}, it was ${round1(mb)}/5.`,
  };
}

// R2 is different: it looks at how much the bedtime varies over the last 14 days.
export function bedtimeSpread(done, today) {
  const recent = done.filter(e => e.bedtime && daysBetween(e.date, today) < 14);
  if (recent.length < MIN_GROUP) return null;
  // Bedtimes after midnight count as "late evening": 00:30 -> 24:30, so 23:30 and 00:30 are 1 h apart.
  const mins = recent.map(e => { const m = toMinutes(e.bedtime); return m < 12 * 60 ? m + 24 * 60 : m; });
  const mean = avg(mins);
  const sd = Math.sqrt(avg(mins.map(m => (m - mean) ** 2)));
  return { sd, n: recent.length };
}

function evaluateR2(done, today) {
  const s = bedtimeSpread(done, today);
  if (!s || s.sd <= BEDTIME_SD_LIMIT) return null;
  return {
    rule: 'R2', experiment: 'fixedBedtime',
    score: s.sd / BEDTIME_SD_LIMIT, // > 1 when the rule triggers, so it ranks like a ~1-point difference
    evidence: `Over your last ${s.n} nights, your bedtime varied by about ${Math.round(s.sd)} minutes `
            + `(typical spread around your average bedtime).`,
  };
}

// Main entry point for F5 + F6.
export function getSuggestions(entries, today) {
  const done = entries.filter(e => e.checkinDone).sort((x, y) => (x.date < y.date ? -1 : 1));
  if (done.length < MIN_DAYS_TOTAL) {
    return { unlocked: false, done: done.length, left: MIN_DAYS_TOTAL - done.length, suggestions: [] };
  }
  const map = byDate(entries);
  const found = [...GROUP_RULES.map(r => evaluateGroupRule(r, done, map)), evaluateR2(done, today)].filter(Boolean);

  // One suggestion per experiment (R7 has two variants): keep the strongest.
  const best = {};
  for (const s of found) if (!best[s.experiment] || s.score > best[s.experiment].score) best[s.experiment] = s;
  const suggestions = Object.values(best).sort((x, y) => y.score - x.score).slice(0, 3);
  return { unlocked: true, done: done.length, left: 0, suggestions };
}

// ---------- F8: comparison card ----------
const METRICS = [
  { key: 'sleepQuality', label: 'Sleep quality', unit: '/5', better: 'higher', get: e => e.sleepQuality },
  { key: 'sleepHours', label: 'Sleep duration', unit: ' h', better: 'higher', get: sleepHours },
  { key: 'mood', label: 'Mood', unit: '/5', better: 'higher', get: e => e.mood },
  { key: 'stress', label: 'Stress', unit: '/5', better: 'lower', get: e => e.stress },
];

function daysFrom(start, n) {
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}

export function compareExperiment(exp, map) {
  const during = daysFrom(exp.startDate, 7).map(d => map[d]).filter(e => e && e.checkinDone);
  const before = daysFrom(addDays(exp.startDate, -7), 7).map(d => map[d]).filter(e => e && e.checkinDone);
  if (during.length < MIN_COMPARE_DAYS || before.length < MIN_COMPARE_DAYS) {
    return { enough: false, daysDuring: during.length, daysBefore: before.length };
  }
  const metrics = METRICS.map(m => {
    const vb = before.map(m.get).filter(v => v != null);
    const vd = during.map(m.get).filter(v => v != null);
    if (!vb.length || !vd.length) return { ...m, before: null, during: null };
    const b = avg(vb), d = avg(vd);
    const improved = m.better === 'higher' ? d - b : b - d;
    return { key: m.key, label: m.label, unit: m.unit, before: round1(b), during: round1(d), improved: round1(improved) };
  });
  const answers = during.map(e => e.experimentAdherence).filter(Boolean);
  const adherence = answers.length
    ? Math.round(100 * answers.reduce((s, a) => s + (a === 'yes' ? 1 : a === 'partly' ? 0.5 : 0), 0) / answers.length)
    : null;
  return { enough: true, daysDuring: during.length, daysBefore: before.length, metrics, adherence };
}

// ---------- F10: high-stress alert ----------
export const STRESS_STREAK = 5;
export const STRESS_ALERT_GAP_DAYS = 7;

export function stressAlertDue(entries, today, lastAlertDate) {
  if (lastAlertDate && daysBetween(lastAlertDate, today) < STRESS_ALERT_GAP_DAYS) return false;
  const done = entries.filter(e => e.checkinDone).sort((x, y) => (x.date < y.date ? -1 : 1));
  const last = done.slice(-STRESS_STREAK);
  if (last.length < STRESS_STREAK) return false;
  if (daysBetween(last[last.length - 1].date, today) > 1) return false; // must be recent
  return last.every(e => e.stress >= 4);
}

// ---------- F13: weekly summary ----------
export function weekStart(key) { // Monday of the week containing key
  const dow = (parseKey(key).getDay() + 6) % 7; // Monday = 0
  return addDays(key, -dow);
}

// Which week should the home screen summarise? Sunday from 18:00: this week. Otherwise: last week.
export function summaryWeekFor(today, hour) {
  const thisWeek = weekStart(today);
  const isSunday = parseKey(today).getDay() === 0;
  return isSunday && hour >= 18 ? thisWeek : addDays(thisWeek, -7);
}

export function weeklySummary(map, start) {
  const days = daysFrom(start, 7);
  const done = days.map(d => map[d]).filter(e => e && e.checkinDone);
  if (!done.length) return null;
  const mean = get => { const v = done.map(get).filter(x => x != null); return v.length ? round1(avg(v)) : null; };
  const best = [...done].sort((a, b) => (b.mood - a.mood) || (a.stress - b.stress))[0];
  const goodThings = done.filter(e => e.goodThing).map(e => e.goodThing);
  return {
    start, end: days[6], checkins: done.length,
    sleepHours: mean(sleepHours), sleepQuality: mean(e => e.sleepQuality),
    mood: mean(e => e.mood), stress: mean(e => e.stress),
    socialDays: done.filter(e => e.social).length,
    bestDay: best.date,
    goodThing: goodThings.length ? goodThings[goodThings.length - 1] : null,
  };
}

// ---------- F9: exam days vs normal days ----------
// periodDays: Set of dates in an exam period (see schedule.js examPeriodDays).
export function examComparison(entries, periodDays) {
  const done = entries.filter(e => e.checkinDone);
  const exam = done.filter(e => periodDays.has(e.date));
  const normal = done.filter(e => !periodDays.has(e.date));
  if (exam.length < MIN_GROUP || normal.length < MIN_GROUP) {
    return { enough: false, examDays: exam.length, normalDays: normal.length };
  }
  const rows = [
    { label: 'Sleep duration', unit: ' h', get: sleepHours },
    { label: 'Sleep quality', unit: '/5', get: e => e.sleepQuality },
    { label: 'Stress', unit: '/5', get: e => e.stress },
    { label: 'Mood', unit: '/5', get: e => e.mood },
    { label: 'Caffeine drinks per day', unit: '', get: e => e.caffeineCount },
  ].map(m => {
    const a = exam.map(m.get).filter(v => v != null), b = normal.map(m.get).filter(v => v != null);
    return { label: m.label, unit: m.unit, exam: a.length ? round1(avg(a)) : null, normal: b.length ? round1(avg(b)) : null };
  });
  return { enough: true, examDays: exam.length, normalDays: normal.length, rows };
}

// ---------- F16: anonymous results for the Balance Week report ----------
// Only averages and counts. No name, no free text, no dates.
export function anonymousSummary(entries, experiments) {
  const done = entries.filter(e => e.checkinDone);
  const mean = get => { const v = done.map(get).filter(x => x != null); return v.length ? round1(avg(v)) : null; };
  const map = byDate(entries);
  return {
    app: 'why-am-i-tired', version: 1,
    checkins: done.length,
    averages: {
      sleepHours: mean(sleepHours), sleepQuality: mean(e => e.sleepQuality),
      mood: mean(e => e.mood), stress: mean(e => e.stress),
    },
    experiments: experiments.filter(x => x.status === 'finished').map(x => {
      const c = compareExperiment(x, map);
      return c.enough
        ? { type: x.type, adherence: c.adherence, results: Object.fromEntries(c.metrics.map(m => [m.key, { before: m.before, during: m.during }])) }
        : { type: x.type, enoughData: false };
    }),
  };
}
