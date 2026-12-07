// Milestone M6 (pure functions, unit-tested):
//   #3  "Why am I tired today?" – explains today's tiredness from the last 3 days, from day 1
//   #8  energy curve – energy taps grouped by time of day
//   #18 Balance score – one weekly score out of 100, with its parts
//   #5  streaks and badges

import { addDays, daysBetween, sleepMinutes, toMinutes } from './util.js';
import { bedtimeSpread, weekStart } from './insights.js';

const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const hours = e => { const m = sleepMinutes(e.bedtime, e.wakeTime); return m == null ? null : m / 60; };
const fmtH = h => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const done = entries => entries.filter(e => e.checkinDone).sort((a, b) => (a.date < b.date ? -1 : 1));

// ---------- #3 Diagnosis ----------
// Looks at today + the 2 days before. Each check gives a weight (how strongly it explains tiredness)
// and a plain-language reason. Returns the reasons, strongest first.
export function diagnose(entries, today) {
  const map = Object.fromEntries(entries.map(e => [e.date, e]));
  const days = [addDays(today, -2), addDays(today, -1), today].map(d => map[d]).filter(Boolean);
  const reasons = [];
  if (!days.length) return { enough: false, reasons };

  const slept = days.map(hours).filter(h => h != null);
  if (slept.length) {
    const a = avg(slept);
    const last = hours(map[today] || {});
    if (last != null && last < 6) reasons.push({ id: 'shortNight', weight: 3 + (6 - last),
      text: `Last night you slept only ${fmtH(last)}. Most students need 7 to 9 hours.` });
    else if (a < 7) reasons.push({ id: 'shortSleep', weight: 2 + (7 - a),
      text: `Over the last ${slept.length} nights you slept ${fmtH(a)} on average: less than the 7 hours your body needs.` });
  }

  const beds = days.filter(e => e.bedtime).map(e => { const m = toMinutes(e.bedtime); return m < 720 ? m + 1440 : m; });
  if (beds.length >= 2 && Math.max(...beds) - Math.min(...beds) >= 120) reasons.push({ id: 'irregular', weight: 2,
    text: `Your bedtime changed by ${Math.round((Math.max(...beds) - Math.min(...beds)) / 60)} hours in a few days. An irregular rhythm tires you like a small jet lag.` });

  const lateLatest = days.filter(e => e.bedtime && toMinutes(e.bedtime) < 360 && toMinutes(e.bedtime) >= 60);
  if (lateLatest.length) reasons.push({ id: 'lateBed', weight: 1.5,
    text: `You went to bed after 1 am ${lateLatest.length === 1 ? 'once' : lateLatest.length + ' times'} recently.` });

  const y = map[addDays(today, -1)];
  if (y && y.lastCaffeine && toMinutes(y.lastCaffeine) >= 16 * 60) reasons.push({ id: 'lateCaffeine', weight: 2,
    text: `Yesterday your last caffeine was at ${y.lastCaffeine}. Caffeine stays in your body 5 to 6 hours and makes sleep lighter.` });

  if (y && y.napMinutes >= 45) reasons.push({ id: 'longNap', weight: 1.5,
    text: `Yesterday you napped about ${y.napMinutes} minutes. Long or late naps make it harder to sleep at night.` });

  const phone = days.filter(e => e.phoneInBed === true).length;
  if (phone >= 2) reasons.push({ id: 'phone', weight: 1.5,
    text: `You used your phone in bed ${phone} nights out of ${days.length}. The light and the scrolling delay sleep.` });

  const poor = days.filter(e => e.sleepQuality != null && e.sleepQuality <= 2).length;
  if (poor >= 2) reasons.push({ id: 'poorQuality', weight: 2,
    text: `You rated your sleep as bad ${poor} times. Even long nights don't rest you if the sleep is broken.` });

  const stressed = days.filter(e => e.stress >= 4).length;
  if (stressed >= 2) reasons.push({ id: 'stress', weight: 2,
    text: `Your stress was high (4 or 5) on ${stressed} days. Stress is tiring by itself and disturbs sleep.` });

  const noMove = days.filter(e => e.active === false).length;
  if (noMove >= 2) reasons.push({ id: 'noActivity', weight: 1,
    text: `You weren't active on ${noMove} days. A short walk often gives more energy than it costs.` });

  const meals = days.filter(e => e.regularMeals === false).length;
  if (meals >= 1) reasons.push({ id: 'meals', weight: 1,
    text: `You skipped regular meals on ${meals === 1 ? 'one day' : meals + ' days'}. Your energy drops when you don't eat enough.` });

  const water = days.filter(e => e.checkinDone && e.water < 4).length;
  if (water >= 2) reasons.push({ id: 'water', weight: 0.8,
    text: `You drank fewer than 4 glasses of water on ${water} days. Even mild dehydration makes you tired.` });

  reasons.sort((a, b) => b.weight - a.weight);
  return { enough: true, days: days.length, reasons: reasons.slice(0, 3) };
}

// ---------- #8 Energy curve ----------
export const ENERGY_SLOTS = [
  { id: 'morning', label: 'Morning', from: 5 * 60, to: 12 * 60 },
  { id: 'afternoon', label: 'Afternoon', from: 12 * 60, to: 18 * 60 },
  { id: 'evening', label: 'Evening', from: 18 * 60, to: 29 * 60 }, // until 5 am
];

function slotOf(time) {
  let m = toMinutes(time); if (m < 5 * 60) m += 24 * 60;
  return ENERGY_SLOTS.find(s => m >= s.from && m < s.to).id;
}

// energy: [{ time: 'HH:MM', level: 1 | 2 | 3 }] in each entry (1 = tired, 2 = OK, 3 = full of energy)
export function energyCurve(entries, minTaps = 3) {
  const taps = entries.flatMap(e => e.energy || []);
  const slots = ENERGY_SLOTS.map(s => {
    const v = taps.filter(t => slotOf(t.time) === s.id).map(t => t.level);
    return { id: s.id, label: s.label, count: v.length, avg: v.length ? Math.round(avg(v) * 10) / 10 : null };
  });
  const ready = slots.filter(s => s.count >= minTaps);
  const best = ready.length >= 2 ? [...ready].sort((a, b) => b.avg - a.avg)[0] : null;
  return { total: taps.length, slots, best };
}

// ---------- #18 Balance score ----------
// Out of 100, from 7 parts. A part with no data is left out and the others are scaled up.
const PARTS = [
  { id: 'duration', label: 'Sleep duration', max: 25 },
  { id: 'regularity', label: 'Regular bedtime', max: 15 },
  { id: 'quality', label: 'Sleep quality', max: 15 },
  { id: 'stress', label: 'Low stress', max: 15 },
  { id: 'mood', label: 'Mood', max: 10 },
  { id: 'social', label: 'Time with others', max: 10 },
  { id: 'activity', label: 'Physical activity', max: 10 },
];
const clamp01 = x => Math.max(0, Math.min(1, x));
const MIN_SCORE_DAYS = 4;

export function balanceScore(entries, start) {
  const end = addDays(start, 6);
  const week = done(entries).filter(e => e.date >= start && e.date <= end);
  if (week.length < MIN_SCORE_DAYS) return { enough: false, days: week.length, need: MIN_SCORE_DAYS };
  const mean = get => { const v = week.map(get).filter(x => x != null); return v.length ? avg(v) : null; };
  const ratio = get => { const v = week.map(get).filter(x => x != null); return v.length ? v.filter(Boolean).length / v.length : null; };

  const h = mean(hours);
  const spread = bedtimeSpread(week, end);
  const raw = {
    // 7–9 h = full points; lose all points at 5 h (or 11 h).
    duration: h == null ? null : clamp01(h < 7 ? (h - 5) / 2 : h > 9 ? (11 - h) / 2 : 1),
    // spread of 30 min or less = full; 2 h or more = 0.
    regularity: spread ? clamp01(1 - (spread.sd - 30) / 90) : null,
    quality: mean(e => e.sleepQuality) == null ? null : (mean(e => e.sleepQuality) - 1) / 4,
    stress: (5 - mean(e => e.stress)) / 4,
    mood: (mean(e => e.mood) - 1) / 4,
    social: ratio(e => e.social),
    activity: ratio(e => e.active),
  };
  const parts = PARTS.map(p => ({ ...p, points: raw[p.id] == null ? null : Math.round(raw[p.id] * p.max) }));
  const counted = parts.filter(p => p.points != null);
  const max = counted.reduce((s, p) => s + p.max, 0);
  const score = Math.round(100 * counted.reduce((s, p) => s + p.points, 0) / max);
  const weakest = [...counted].sort((a, b) => a.points / a.max - b.points / b.max)[0];
  return { enough: true, days: week.length, score, parts, weakest };
}

export function scoreLabel(score) {
  return score >= 80 ? 'Great balance' : score >= 65 ? 'Good balance' : score >= 50 ? 'Could be better' : 'Tough week';
}

// ---------- #5 Streaks and badges ----------
// The streak counts consecutive days with a check-in, ending today or yesterday
// (so it is not broken in the morning before you had time to do today's).
export function currentStreak(entries, today) {
  const set = new Set(done(entries).map(e => e.date));
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export function bestStreak(entries) {
  const dates = done(entries).map(e => e.date);
  let best = 0, run = 0, prev = null;
  for (const d of dates) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

export const BADGES = [
  { id: 'first', icon: '🌱', title: 'First step', how: 'Do your first check-in.' },
  { id: 'streak7', icon: '🔥', title: 'One week', how: '7 check-ins in a row.' },
  { id: 'streak30', icon: '🏆', title: 'One month', how: '30 check-ins in a row.' },
  { id: 'unlock', icon: '🔓', title: 'Insights unlocked', how: '14 check-ins in total.' },
  { id: 'experiment', icon: '🧪', title: 'Scientist', how: 'Finish a 7-day experiment.' },
  { id: 'threeExp', icon: '🔬', title: 'Researcher', how: 'Finish 3 experiments.' },
  { id: 'goodThings', icon: '✿', title: 'Glass half full', how: 'Write 10 good things.' },
  { id: 'sleep7', icon: '😴', title: 'Well rested', how: '7 nights of 7 hours or more in a row.' },
  { id: 'energy', icon: '⚡', title: 'Energy explorer', how: 'Log your energy 20 times.' },
  { id: 'score80', icon: '⚖', title: 'In balance', how: 'Reach a Balance score of 80.' },
];

export function earnedBadges(entries, experiments, today) {
  const d = done(entries);
  const finished = experiments.filter(x => x.status === 'finished').length;
  let rested = 0, restedBest = 0;
  for (const e of d) { const h = hours(e); rested = h != null && h >= 7 ? rested + 1 : 0; restedBest = Math.max(restedBest, rested); }
  // Best Balance score over all past weeks.
  const weeks = [...new Set(d.map(e => weekStart(e.date)))];
  const bestScore = Math.max(0, ...weeks.map(w => balanceScore(entries, w)).filter(s => s.enough).map(s => s.score));
  const streak = bestStreak(entries);
  const has = {
    first: d.length >= 1,
    streak7: streak >= 7,
    streak30: streak >= 30,
    unlock: d.length >= 14,
    experiment: finished >= 1,
    threeExp: finished >= 3,
    goodThings: entries.filter(e => e.goodThing).length >= 10,
    sleep7: restedBest >= 7,
    energy: entries.flatMap(e => e.energy || []).length >= 20,
    score80: bestScore >= 80,
  };
  return BADGES.map(b => ({ ...b, earned: Boolean(has[b.id]) }));
}
