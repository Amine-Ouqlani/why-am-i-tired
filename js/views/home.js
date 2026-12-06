// F4 – Home screen: today's status, sleep buttons (F3), quick buttons (F2), observation counter (F5).

import { getEntry, updateEntry, getSettings, updateSettings, checkinCount, allEntries, activeExperiment, getExams } from '../store.js';
import { examTomorrow, bedtimeOptions } from '../schedule.js';
import { esc, dateKey, daysBetween, hhmm, sleepMinutes, fmtDuration, fmtDate, toast } from '../util.js';
import { OBSERVATION_DAYS } from '../config.js';
import { EXPERIMENTS, stressAlertDue, weeklySummary, summaryWeekFor, byDate } from '../insights.js';
import { summaryCard, stressAlertCard } from './cards.js';

const STALE_BEDTIME_MS = 20 * 60 * 60 * 1000; // a "Good night" older than 20 h is ignored
const MIN_SLEEP_MS = 60 * 60 * 1000;          // "Good morning" less than 1 h later is a mistake

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function render(root) {
  let alertVisible = false;

  function draw() {
    const today = dateKey();
    const entry = getEntry(today);
    const settings = getSettings();
    let pending = settings.pendingBedtime;
    if (pending && Date.now() - pending.at > STALE_BEDTIME_MS) {
      updateSettings({ pendingBedtime: null });
      pending = null;
    }
    const slept = sleepMinutes(entry.bedtime, entry.wakeTime);
    const done = checkinCount();
    const left = Math.max(0, OBSERVATION_DAYS - done);
    const name = settings.firstName ? `, ${esc(settings.firstName)}` : '';
    const entries = allEntries();
    const active = activeExperiment(today);

    // F13: weekly summary, until the user closes it.
    const week = summaryWeekFor(today, new Date().getHours());
    const summary = settings.dismissedSummary === week ? null : weeklySummary(byDate(entries), week);

    // F10: high-stress alert. Once shown, it stays on screen until closed,
    // and it can only come back 7 days later.
    if (settings.stressAlertEnabled && stressAlertDue(entries, today, settings.lastStressAlert)) {
      updateSettings({ lastStressAlert: today });
      alertVisible = true;
    }
    const showAlert = alertVisible;

    // F9: exam tomorrow. F11: on a low-mood day, bring back one good thing written earlier.
    const exam = examTomorrow(getExams(), today);
    const goods = entries.filter(e => e.goodThing && e.date !== today);
    const goodThing = entry.checkinDone && entry.mood != null && entry.mood <= 2 && goods.length
      ? goods[[...today].reduce((a, c) => a + c.charCodeAt(0), 0) % goods.length] : null;

    root.innerHTML = `
      <h1>${greeting()}${name}</h1>
      <p class="muted">${fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>

      <section class="card ${entry.checkinDone ? 'done' : 'todo'}">
        ${entry.checkinDone
          ? `<h2>✓ Today's check-in is done</h2>
             <p class="muted">Mood ${entry.mood}/5 · Stress ${entry.stress}/5 · Sleep quality ${entry.sleepQuality}/5</p>
             <a class="btn ghost" href="#/checkin">Edit</a>`
          : `<h2>Today's check-in</h2>
             <p class="muted">About 30 seconds. Best done in the evening.</p>
             <a class="btn primary" href="#/checkin">Start check-in</a>`}
      </section>

      <section class="card">
        <h2>Sleep</h2>
        ${slept != null
          ? `<p>Last night: <b>${fmtDuration(slept)}</b> <span class="muted">(${entry.bedtime} → ${entry.wakeTime})</span></p>`
          : '<p class="muted">No sleep recorded for last night yet.</p>'}
        ${pending
          ? `<p class="muted">Good night recorded at ${pending.time}.</p>
             <div class="row">
               <button class="btn primary" id="morning">☀ Good morning</button>
               <button class="btn ghost" id="cancelNight">Cancel</button>
             </div>`
          : '<button class="btn" id="night">🌙 Good night</button>'}
      </section>

      <section class="card">
        <h2>Quick log</h2>
        <div class="quick">
          <div class="quick-item">
            <span class="big">${entry.water}</span><span class="muted">glasses of water</span>
            <div class="row">
              <button class="btn small ghost" id="waterMinus" aria-label="Remove a glass" ${entry.water ? '' : 'disabled'}>−</button>
              <button class="btn small" id="water">+1 water</button>
            </div>
          </div>
          <div class="quick-item">
            <span class="big">${entry.caffeineCount}</span>
            <span class="muted">${entry.lastCaffeine ? `caffeine · last at ${entry.lastCaffeine}` : 'caffeine today'}</span>
            <button class="btn small" id="coffee">+1 coffee</button>
          </div>
        </div>
      </section>

      ${active
        ? `<section class="card soft">
             <h2>Experiment: ${EXPERIMENTS[active.type].title}</h2>
             <p class="muted">Day ${daysBetween(active.startDate, today) + 1} of 7 · ${EXPERIMENTS[active.type].how}</p>
             <a class="btn small" href="#/insights">See details</a>
           </section>`
        : `<section class="card soft">
             <h2>Your insights</h2>
             ${left > 0
               ? `<p>Suggestions unlock after <b>${OBSERVATION_DAYS}</b> check-ins. <b>${left}</b> to go.</p>
                  <div class="progress"><span style="width:${Math.round(100 * done / OBSERVATION_DAYS)}%"></span></div>`
               : '<p>Your suggestions are ready.</p><a class="btn small" href="#/insights">See what we noticed</a>'}
           </section>`}

      ${exam ? `<section class="card accent">
          <h2>📅 Exam tomorrow${exam.time ? ' at ' + esc(exam.time) : ''}</h2>
          <p>${exam.label ? esc(exam.label) + '. ' : ''}Sleep helps memory more than one more hour of revision.
             Aim to be in bed by <b>${settings.chosenBedtime || bedtimeOptions(settings.wakeTime)[1].bedtime}</b>.</p>
          <a class="btn small" href="#/tools">Bedtime calculator</a>
        </section>` : ''}

      ${goodThing ? `<section class="card soft">
          <h2>✿ A good moment from ${esc(fmtDate(goodThing.date, { day: 'numeric', month: 'long' }))}</h2>
          <p>“${esc(goodThing.goodThing)}”</p>
          <a class="btn small ghost" href="#/goodthings">See all my good things</a>
        </section>` : ''}

      ${summary ? summaryCard(summary, { dismissible: true }) : ''}

      <section class="card">
        <h2>Tools</h2>
        <div class="row">
          <a class="btn" href="#/breathe">◯ Breathe</a>
          <a class="btn" href="#/tools">📚 Study timer, exams, bedtime</a>
        </div>
      </section>`;

    if (showAlert) {
      root.insertAdjacentHTML('afterbegin', stressAlertCard());
      root.querySelector('#closeAlert').onclick = () => { alertVisible = false; root.querySelector('#stressAlert').remove(); };
    }
    root.querySelector('#dismissSummary')?.addEventListener('click', () => {
      updateSettings({ dismissedSummary: summary.start });
      draw();
    });

    root.querySelector('#night')?.addEventListener('click', () => {
      updateSettings({ pendingBedtime: { time: hhmm(), at: Date.now() } });
      toast('Good night! Tap "Good morning" when you wake up.');
      draw();
    });
    root.querySelector('#morning')?.addEventListener('click', () => {
      if (Date.now() - pending.at < MIN_SLEEP_MS) {
        toast('Less than an hour since "Good night": not saved. Tap Cancel if it was a mistake.');
        return;
      }
      updateEntry(today, { bedtime: pending.time, wakeTime: hhmm() });
      updateSettings({ pendingBedtime: null });
      toast('Sleep saved. You can correct the times in the check-in.');
      draw();
    });
    root.querySelector('#cancelNight')?.addEventListener('click', () => {
      updateSettings({ pendingBedtime: null });
      draw();
    });
    root.querySelector('#water').onclick = () => { updateEntry(today, { water: entry.water + 1 }); draw(); };
    root.querySelector('#waterMinus').onclick = () => { updateEntry(today, { water: Math.max(0, entry.water - 1) }); draw(); };
    root.querySelector('#coffee').onclick = () => {
      updateEntry(today, { lastCaffeine: hhmm(), caffeineCount: entry.caffeineCount + 1 });
      toast('Caffeine logged at ' + hhmm());
      draw();
    };
  }

  draw();
}
