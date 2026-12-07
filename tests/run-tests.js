// Unit tests for the rule engine and calculations (cahier des charges, section 7: "unit tests").
// Run with:  node tests/run-tests.js

import assert from 'node:assert/strict';
import { sleepMinutes, addDays, daysBetween } from '../js/util.js';
import {
  getSuggestions, compareExperiment, stressAlertDue, weeklySummary, weekStart, summaryWeekFor,
  bedtimeSpread, anonymousSummary, byDate, MIN_DAYS_TOTAL, examComparison,
} from '../js/insights.js';
import {
  bedtimeOptions, minutesToHHMM, examTomorrow, upcomingExams, examPeriodDays, studyTimerState, dueReminders, smartWake,
} from '../js/schedule.js';
import {
  diagnose, energyCurve, balanceScore, currentStreak, bestStreak, earnedBadges,
} from '../js/wellbeing.js';
import {
  loadFor, studyWeeks, focusStats, monthReport, challengeProgress, wrapped, semesterRange,
} from '../js/study.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

// Build a realistic entry; override any field.
function entry(date, over = {}) {
  return {
    date, bedtime: '23:30', wakeTime: '07:30', sleepQuality: 3, mood: 3, stress: 3,
    lastCaffeine: null, caffeineCount: 0, regularMeals: true, water: 6, active: true, social: true,
    goodThing: '', checkinDone: true, experimentAdherence: null, ...over,
  };
}
function days(start, n, fn) {
  return Array.from({ length: n }, (_, i) => fn(addDays(start, i), i));
}
const START = '2027-02-01'; // a Monday
const TODAY = addDays(START, 19);

console.log('util');
{
  const at = (d, hm) => new Date(`2027-01-${d}T${hm}:00`).getTime();
  test('smart alarm: last cycle end inside the window', () => {
    // bed 23:00 -> asleep 23:15 -> cycles end 06:45 (5), 08:15 (6). Window 06:30–07:30 -> 06:45
    const r = smartWake(at(10, '23:00'), '06:30', '07:30');
    assert.equal(r.wakeMs, at(11, '06:45')); assert.equal(r.cycles, 5); assert.equal(r.onCycle, true);
  });
  test('smart alarm: no cycle in window -> end of window', () => {
    const r = smartWake(at(10, '23:00'), '07:00', '07:30');
    assert.equal(r.wakeMs, at(11, '07:30')); assert.equal(r.onCycle, false);
  });
  test('smart alarm: bed after midnight, window same day', () => {
    // bed 00:30 -> asleep 00:45 -> 06:45 (4 cycles), 08:15 (5). Window 06:00–08:30 -> 08:15
    const r = smartWake(at(11, '00:30'), '06:00', '08:30');
    assert.equal(r.wakeMs, at(11, '08:15')); assert.equal(r.cycles, 5);
  });
}
test('sleep across midnight', () => assert.equal(sleepMinutes('23:30', '07:00'), 450));
test('sleep same day', () => assert.equal(sleepMinutes('01:00', '08:30'), 450));
test('equal times = 0, not 24 h', () => assert.equal(sleepMinutes('07:00', '07:00'), 0));
test('missing time = null', () => assert.equal(sleepMinutes(null, '07:00'), null));
test('addDays across month', () => assert.equal(addDays('2027-01-31', 1), '2027-02-01'));
test('daysBetween', () => assert.equal(daysBetween('2027-02-01', '2027-02-08'), 7));

console.log('F5 observation phase');
test('no suggestion before 14 check-ins', () => {
  const es = days(START, MIN_DAYS_TOTAL - 1, d => entry(d, { social: false, mood: 1 }));
  const r = getSuggestions(es, TODAY);
  assert.equal(r.unlocked, false);
  assert.equal(r.left, 1);
});
test('days without check-in do not count', () => {
  const es = days(START, 20, (d, i) => entry(d, { checkinDone: i < 10 }));
  assert.equal(getSuggestions(es, TODAY).unlocked, false);
});

console.log('F6 rules');
test('nothing to suggest when all days are the same', () => {
  const r = getSuggestions(days(START, 20, d => entry(d)), TODAY);
  assert.equal(r.unlocked, true);
  assert.equal(r.suggestions.length, 0);
});
test('R6: lower mood without social contact triggers "see friends"', () => {
  const es = days(START, 20, (d, i) => i % 2 ? entry(d, { social: false, mood: 2 }) : entry(d, { social: true, mood: 4 }));
  const s = getSuggestions(es, TODAY).suggestions;
  assert.equal(s[0].experiment, 'seeFriends');
  assert.match(s[0].evidence, /10 days without real time with someone, your mood was 2\/5/);
});
test('R6 not triggered when difference is below 0.7', () => {
  const es = days(START, 20, (d, i) => i % 2 ? entry(d, { social: false, mood: 3 }) : entry(d, { social: true, mood: 3.6 }));
  assert.equal(getSuggestions(es, TODAY).suggestions.length, 0);
});
test('R6 not triggered with fewer than 5 days in a group', () => {
  const es = days(START, 20, (d, i) => i < 4 ? entry(d, { social: false, mood: 1 }) : entry(d, { social: true, mood: 5 }));
  assert.equal(getSuggestions(es, TODAY).suggestions.length, 0);
});
test('R1: late caffeine is compared with the NEXT night', () => {
  // Even days: caffeine at 18:00. The following (odd) day has bad sleep quality.
  const es = days(START, 20, (d, i) => entry(d, {
    lastCaffeine: i % 2 === 0 ? '18:00' : '10:00',
    sleepQuality: i % 2 === 1 ? 2 : 4,
  }));
  const s = getSuggestions(es, TODAY).suggestions;
  assert.equal(s[0].experiment, 'noLateCaffeine');
  assert.match(s[0].evidence, /caffeine after 16:00, your sleep quality was 2\/5/);
});
test('R1: caffeine at 15:59 is not "late"', () => {
  const es = days(START, 20, (d, i) => entry(d, {
    lastCaffeine: i % 2 === 0 ? '15:59' : null,
    sleepQuality: i % 2 === 1 ? 2 : 4,
  }));
  assert.ok(!getSuggestions(es, TODAY).suggestions.some(s => s.experiment === 'noLateCaffeine'));
});
test('R3: higher stress without regular meals', () => {
  const es = days(START, 20, (d, i) => entry(d, { regularMeals: i % 2 === 0, stress: i % 2 === 0 ? 2 : 4 }));
  assert.equal(getSuggestions(es, TODAY).suggestions[0].experiment, 'lunchBreak');
});
test('R2: irregular bedtimes trigger "fixed bedtime", 23:30 vs 00:30 counts as 1 h', () => {
  const regular = days(START, 20, (d, i) => entry(d, { bedtime: i % 2 ? '23:30' : '00:30' }));
  assert.ok(bedtimeSpread(regular, TODAY).sd <= 31);
  const irregular = days(START, 20, (d, i) => entry(d, { bedtime: ['21:30', '01:30', '23:30', '03:00'][i % 4] }));
  assert.ok(getSuggestions(irregular, TODAY).suggestions.some(s => s.experiment === 'fixedBedtime'));
});
test('at most 3 suggestions, strongest first, one per experiment', () => {
  const es = days(START, 20, (d, i) => {
    const bad = i % 2 === 1;
    return entry(d, { social: !bad, active: !bad, regularMeals: !bad, water: bad ? 2 : 7,
                      mood: bad ? 1 : 5, stress: bad ? 5 : 1 });
  });
  const s = getSuggestions(es, TODAY).suggestions;
  assert.equal(s.length, 3);
  assert.equal(new Set(s.map(x => x.experiment)).size, 3);
  for (let i = 1; i < s.length; i++) assert.ok(s[i - 1].score >= s[i].score);
});

console.log('F8 comparison card');
test('compares the 7 experiment days with the 7 days before', () => {
  const exp = { type: 'walk', startDate: addDays(START, 7), status: 'finished' };
  const es = days(START, 14, (d, i) => entry(d, i < 7
    ? { mood: 2, stress: 4, sleepQuality: 3 }
    : { mood: 4, stress: 2, sleepQuality: 4, experimentAdherence: i % 2 ? 'yes' : 'partly' }));
  const c = compareExperiment(exp, byDate(es));
  assert.equal(c.enough, true);
  const mood = c.metrics.find(m => m.key === 'mood');
  assert.deepEqual([mood.before, mood.during, mood.improved], [2, 4, 2]);
  const stress = c.metrics.find(m => m.key === 'stress');
  assert.equal(stress.improved, 2); // stress going down is an improvement
  assert.equal(c.adherence, 79);     // days 7..13: 4 yes + 3 partly -> (4 + 1.5) / 7 = 78.6 %
});
test('not enough data when fewer than 4 check-ins in a week', () => {
  const exp = { type: 'walk', startDate: addDays(START, 7) };
  const es = days(START, 14, (d, i) => entry(d, { checkinDone: i >= 7 || i < 3 }));
  assert.equal(compareExperiment(exp, byDate(es)).enough, false);
});

console.log('F10 high-stress alert');
const streak = (n, stress = 5) => days(addDays(TODAY, -(n - 1)), n, d => entry(d, { stress }));
test('fires after 5 check-ins in a row with stress 4 or 5', () => assert.equal(stressAlertDue(streak(5), TODAY, null), true));
test('does not fire after 4', () => assert.equal(stressAlertDue(streak(4), TODAY, null), false));
test('does not fire if one day is 3', () => {
  const es = streak(5); es[2].stress = 3;
  assert.equal(stressAlertDue(es, TODAY, null), false);
});
test('at most once every 7 days', () => {
  assert.equal(stressAlertDue(streak(5), TODAY, addDays(TODAY, -6)), false);
  assert.equal(stressAlertDue(streak(5), TODAY, addDays(TODAY, -7)), true);
});
test('old streak does not fire', () => {
  const es = days(addDays(TODAY, -10), 5, d => entry(d, { stress: 5 }));
  assert.equal(stressAlertDue(es, TODAY, null), false);
});

console.log('F13 weekly summary');
test('weekStart gives Monday', () => {
  assert.equal(weekStart('2027-02-07'), '2027-02-01'); // Sunday
  assert.equal(weekStart('2027-02-01'), '2027-02-01'); // Monday
});
test('Sunday evening summarises this week, Monday summarises last week', () => {
  assert.equal(summaryWeekFor('2027-02-07', 19), '2027-02-01');
  assert.equal(summaryWeekFor('2027-02-07', 10), '2027-01-25');
  assert.equal(summaryWeekFor('2027-02-08', 9), '2027-02-01');
});
test('summary values', () => {
  const es = days(START, 7, (d, i) => entry(d, { mood: i === 3 ? 5 : 3, social: i < 2, goodThing: i === 5 ? 'Picnic' : '' }));
  const s = weeklySummary(byDate(es), START);
  assert.equal(s.checkins, 7);
  assert.equal(s.sleepHours, 8);
  assert.equal(s.bestDay, addDays(START, 3));
  assert.equal(s.socialDays, 2);
  assert.equal(s.goodThing, 'Picnic');
});
test('no summary for an empty week', () => assert.equal(weeklySummary({}, START), null));

console.log('F16 anonymous results');
test('contains no free text', () => {
  const es = days(START, 14, d => entry(d, { goodThing: 'secret text' }));
  const json = JSON.stringify(anonymousSummary(es, [{ type: 'walk', startDate: addDays(START, 7), status: 'finished' }]));
  assert.ok(!json.includes('secret'));
  assert.ok(!json.includes('2027'));
});

console.log('F12 bedtime calculator');
test('wake 07:00 gives 21:45 (6 cycles) and 23:15 (5 cycles)', () => {
  assert.deepEqual(bedtimeOptions('07:00').map(o => o.bedtime), ['21:45', '23:15']);
});
test('early wake-up crosses midnight', () => {
  assert.deepEqual(bedtimeOptions('05:00').map(o => o.bedtime), ['19:45', '21:15']);
  assert.deepEqual(bedtimeOptions('08:30').map(o => o.bedtime), ['23:15', '00:45']);
});
test('minutesToHHMM wraps around', () => {
  assert.equal(minutesToHHMM(-30), '23:30');
  assert.equal(minutesToHHMM(1440 + 5), '00:05');
});

console.log('F9 exam mode');
const exams = [{ id: 'a', date: '2027-02-10', time: '08:00', label: 'Maths' }, { id: 'b', date: '2027-02-20' }];
test('exam tomorrow', () => {
  assert.equal(examTomorrow(exams, '2027-02-09').label, 'Maths');
  assert.equal(examTomorrow(exams, '2027-02-10'), null);
});
test('upcoming exams are sorted and exclude past ones', () => {
  assert.deepEqual(upcomingExams(exams, '2027-02-11').map(e => e.id), ['b']);
});
test('exam period = exam day + 3 days before', () => {
  const p = examPeriodDays([exams[0]]);
  assert.deepEqual([...p].sort(), ['2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10']);
});
test('exam vs normal comparison', () => {
  const es = days(START, 20, d => entry(d, { stress: d >= '2027-02-07' && d <= '2027-02-11' ? 5 : 2 }));
  const p = examPeriodDays([{ date: '2027-02-10' }, { date: '2027-02-11' }]);
  const c = examComparison(es, p);
  assert.equal(c.enough, true);
  assert.equal(c.examDays, 5);
  const stress = c.rows.find(r => r.label === 'Stress');
  assert.deepEqual([stress.exam, stress.normal], [5, 2]);
});
test('exam comparison needs 5 days in each group', () => {
  const es = days(START, 8, d => entry(d));
  assert.equal(examComparison(es, examPeriodDays([{ date: addDays(START, 2) }])).enough, false);
});

console.log('F9 study-break timer');
test('work then break then work again', () => {
  const t0 = 0, min = 60000;
  assert.deepEqual(studyTimerState(t0, 10 * min, 50, 10), { phase: 'work', remainingMs: 40 * min, round: 1 });
  assert.deepEqual(studyTimerState(t0, 55 * min, 50, 10), { phase: 'break', remainingMs: 5 * min, round: 1 });
  assert.deepEqual(studyTimerState(t0, 61 * min, 50, 10), { phase: 'work', remainingMs: 49 * min, round: 2 });
});

console.log('F17 reminders');
const baseSettings = { checkinReminder: true, reminderTime: '21:30', examReminder: true, examReminderTime: '21:00',
  windDown: true, chosenBedtime: '23:15', wakeTime: '07:00' };
const rem = over => dueReminders({ nowMin: 21 * 60 + 40, today: '2027-02-09', settings: baseSettings,
  checkinDone: false, exams, shownIds: [], ...over });
test('check-in and exam reminders are due at 21:40, wind-down (22:45) is not yet', () => {
  assert.deepEqual(rem().map(r => r.id), ['checkin', 'exam']);
});
test('exam reminder text includes time and bedtime', () => {
  const r = rem().find(x => x.id === 'exam');
  assert.equal(r.title, 'Exam tomorrow at 08:00');
  assert.match(r.body, /bed by 23:15/);
});
test('no check-in reminder when the check-in is done', () => {
  assert.ok(!rem({ checkinDone: true }).some(r => r.id === 'checkin'));
});
test('a reminder is shown only once a day', () => {
  assert.deepEqual(rem({ shownIds: ['checkin'] }).map(r => r.id), ['exam']);
});
test('reminders more than 3 h late are dropped', () => {
  // 3 h after 21:30: check-in (21:30) and exam (21:00) are too late; wind-down (22:45) is still due.
  assert.deepEqual(rem({ nowMin: 21 * 60 + 30 + 180 }).map(r => r.id), ['winddown']);
});
test('never more than 3 per day', () => {
  assert.equal(rem({ nowMin: 23 * 60, shownIds: ['x', 'y'] }).length, 1);
});
test('disabled reminders never fire', () => {
  assert.equal(rem({ settings: { ...baseSettings, checkinReminder: false, examReminder: false, windDown: false } }).length, 0);
});

console.log('M6: new rules R8, R9');
test('R8 phone in bed lowers sleep quality -> noPhoneBed', () => {
  const es = days(START, 20, (d, i) => entry(d, { phoneInBed: i % 2 === 0, sleepQuality: i % 2 === 0 ? 2 : 4 }));
  const r = getSuggestions(es, addDays(START, 19));
  assert.ok(r.suggestions.some(s => s.experiment === 'noPhoneBed' && s.rule === 'R8'));
});
test('R9 compares a long nap with the NEXT night', () => {
  // Long nap on even days; the following (odd) day has bad sleep quality.
  const es = days(START, 20, (d, i) => entry(d, { napMinutes: i % 2 === 0 ? 90 : 0, sleepQuality: i % 2 === 1 ? 2 : 4 }));
  const r = getSuggestions(es, addDays(START, 19));
  assert.ok(r.suggestions.some(s => s.experiment === 'shortNaps'));
});

console.log('M6: diagnosis');
test('no data -> not enough', () => assert.equal(diagnose([], TODAY).enough, false));
test('short last night comes first', () => {
  const es = [entry(addDays(TODAY, -1)), entry(TODAY, { bedtime: '02:30', wakeTime: '07:00' })];
  assert.equal(diagnose(es, TODAY).reasons[0].id, 'shortNight');
});
test('late caffeine yesterday is found', () => {
  const es = [entry(addDays(TODAY, -1), { lastCaffeine: '18:30' }), entry(TODAY)];
  assert.ok(diagnose(es, TODAY).reasons.some(r => r.id === 'lateCaffeine'));
});
test('balanced days -> no reason, at most 3 reasons otherwise', () => {
  assert.equal(diagnose([entry(addDays(TODAY, -1)), entry(TODAY)], TODAY).reasons.length, 0);
  const bad = { bedtime: '03:00', wakeTime: '07:00', sleepQuality: 1, stress: 5, active: false, regularMeals: false, water: 1, phoneInBed: true };
  const es = [0, 1, 2].map(i => entry(addDays(TODAY, -i), bad));
  assert.equal(diagnose(es, TODAY).reasons.length, 3);
});
test('irregular bedtimes are found (23:00 vs 02:00)', () => {
  const es = [entry(addDays(TODAY, -1), { bedtime: '23:00' }), entry(TODAY, { bedtime: '02:00', wakeTime: '10:00' })];
  assert.ok(diagnose(es, TODAY).reasons.some(r => r.id === 'irregular'));
});

console.log('M6: energy, score, streaks, badges');
test('energy curve finds the best part of the day', () => {
  const es = days(START, 4, d => entry(d, { energy: [{ time: '09:00', level: 3 }, { time: '15:00', level: 1 }] }));
  const c = energyCurve(es);
  assert.equal(c.best.id, 'morning');
  assert.equal(c.slots.find(s => s.id === 'afternoon').avg, 1);
});
test('energy taps after midnight count as evening', () => {
  const c = energyCurve([entry(START, { energy: [{ time: '01:30', level: 2 }] })], 1);
  assert.equal(c.slots.find(s => s.id === 'evening').count, 1);
});
test('Balance score needs 4 days, perfect week = 100', () => {
  assert.equal(balanceScore(days(START, 3, d => entry(d)), START).enough, false);
  const perfect = days(START, 7, d => entry(d, { sleepQuality: 5, mood: 5, stress: 1 }));
  assert.equal(balanceScore(perfect, START).score, 100);
});
test('Balance score: bad week is low and names the weakest part', () => {
  const bad = days(START, 7, d => entry(d, { bedtime: '02:00', wakeTime: '07:00', sleepQuality: 2, stress: 4, mood: 2, social: false, active: false }));
  const s = balanceScore(bad, START);
  assert.ok(s.score < 40, 'score ' + s.score);
  assert.ok(['social', 'activity', 'duration'].includes(s.weakest.id));
});
test('streak counts up to yesterday, best streak over history', () => {
  const es = [...days(START, 5, d => entry(d)), ...days(addDays(START, 7), 3, d => entry(d))];
  assert.equal(currentStreak(es, addDays(START, 10)), 3);   // yesterday ends a 3-day run
  assert.equal(currentStreak(es, addDays(START, 12)), 0);   // gap of one day
  assert.equal(bestStreak(es), 5);
});
test('badges: first, one week, insights unlocked', () => {
  const b = Object.fromEntries(earnedBadges(days(START, 14, d => entry(d)), [], TODAY).map(x => [x.id, x.earned]));
  assert.equal(b.first, true); assert.equal(b.streak7, true); assert.equal(b.unlock, true); assert.equal(b.streak30, false);
});

console.log('M7: planner, study, report, challenges, wrapped');
test('load warning: 1 exam + 2 deadlines in 7 days is heavy, 2 deadlines is not', () => {
  const plans = [{ date: START, type: 'deadline' }, { date: addDays(START, 3), type: 'deadline' }, { date: addDays(START, 9), type: 'deadline' }];
  assert.equal(loadFor(plans, [], START).heavy, false);
  assert.equal(loadFor(plans, [{ date: addDays(START, 5) }], START).heavy, true);
  assert.equal(loadFor(plans, [{ date: addDays(START, 5) }], START).items.length, 3);
});
test('study weeks sum the minutes per week', () => {
  const blocks = [{ date: START, minutes: 50, start: '09:00' }, { date: addDays(START, 2), minutes: 25, start: '14:00' }];
  const w = studyWeeks(blocks, [], START, 2);
  assert.equal(w[1].hours, 1.3); assert.equal(w[0].hours, 0);
});
test('focus: best part of the day and effect of a short night', () => {
  const es = days(START, 6, (d, i) => entry(d, i < 3 ? { bedtime: '02:00', wakeTime: '07:00' } : {}));
  const blocks = days(START, 6, (d, i) => [
    { date: d, start: '09:00', minutes: 50, focus: i < 3 ? 2 : 4 },
    { date: d, start: '20:00', minutes: 50, focus: 2 }]).flat();
  const f = focusStats(blocks, es);
  assert.equal(f.best.id, 'morning');
  assert.ok(f.sleepEffect.short < f.sleepEffect.normal);
});
test('monthly report finds factors of good days', () => {
  const es = days('2027-03-01', 20, (d, i) => entry(d, i % 2
    ? { mood: 5, stress: 1, active: true } : { mood: 2, stress: 4, active: false }));
  const r = monthReport(es, [], '2027-03');
  assert.equal(r.enough, true);
  assert.equal(r.factors[0].id, 'active');
  assert.equal(monthReport(es.slice(0, 4), [], '2027-03').enough, false);
});
test('challenge: 5 days won out of 7 completes it; future days are not counted', () => {
  const es = days(START, 7, (d, i) => entry(d, { water: i < 5 ? 7 : 2 }));
  const p = challengeProgress({ type: 'hydration', startDate: START }, es, addDays(START, 6));
  assert.equal(p.won, 5); assert.equal(p.completed, true);
  const early = challengeProgress({ type: 'hydration', startDate: START }, es, addDays(START, 2));
  assert.equal(early.days.filter(d => d.state === 'future').length, 4);
});
test('wrapped totals and semester range', () => {
  const es = days(START, 30, d => entry(d, { goodThing: 'x', sportMinutes: 30 }));
  const w = wrapped(es, [{ date: START, minutes: 120 }], [], START, addDays(START, 29));
  assert.equal(w.days, 30); assert.equal(w.totalSleepHours, 240); assert.equal(w.goodThings, 30);
  assert.equal(w.studyHours, 2); assert.equal(w.sportMinutes, 900);
  assert.equal(semesterRange('2027-01-15').from, '2026-09-01');
  assert.equal(semesterRange('2027-03-15').from, '2027-02-01');
});

console.log('M8: French translation');
{
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => 'fr', setItem() {} };
  const { tr } = await import('../js/i18n.js');
  test('exact sentence', () => assert.equal(tr('Check-in saved. Thank you!'), 'Bilan enregistré. Merci !'));
  test('single words only when alone ("no" inside a sentence is kept)', () => {
    assert.equal(tr('No'), 'Non');
    assert.equal(tr('Start'), 'Commencer');
    assert.ok(!tr('No account, no advertising, no tracking.').includes('non'));
  });
  test('numbers are copied, decimals get a comma', () =>
    assert.equal(tr('Mood 4/5 · Stress 2/5 · Sleep quality 3.5/5'), 'Humeur 4/5 · Stress 2/5 · Qualité du sommeil 3,5/5'));
  test('nested text is translated too', () =>
    assert.equal(tr('On the 6 days with caffeine after 16:00, your sleep quality was 2.5/5. On the 9 days without, it was 4/5.'),
      'Les 6 jours avec de la caféine après 16:00, qualité du sommeil : 2,5/5 en moyenne. Les 9 jours sans : 4/5.'));
  test('the most specific pattern wins', () =>
    assert.equal(tr('/100 · Good balance · week of 30 Nov'), '/100 · Bon équilibre · semaine du 30 Nov'));
  test('line breaks from the source code are ignored', () =>
    assert.equal(tr('Remind me to wind down 30 minutes before\n      my bedtime (22:45)'), 'Me rappeler de me détendre 30 minutes avant mon coucher (22:45)'));
  test('unknown text stays as it is', () => assert.equal(tr('Zorglub'), 'Zorglub'));
  globalThis.localStorage = saved;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
