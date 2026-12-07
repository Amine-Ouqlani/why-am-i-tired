// Smart alarm – only in the Android app (the native side is in android/, reached through window.AndroidAlarm).
// The phone lies on the mattress; the motion sensor and Google's Sleep API look for a light-sleep moment
// inside your wake-up window. A system alarm at the end of the window is always set, as a safety net.

import { getSettings, updateSettings, updateEntry } from '../store.js';
import { hhmm, dateKey, toMinutes, toast } from '../util.js';
import { minutesToHHMM } from '../schedule.js';

const A = () => window.AndroidAlarm;
export const hasNativeAlarm = () => Boolean(A());
const json = s => { try { return JSON.parse(s); } catch { return null; } };

const PROBLEMS = {
  notifications: 'Allow notifications, so the alarm can show on the lock screen.',
  fullscreen: 'Allow full-screen alarms, so the alarm screen opens over the lock screen.',
  exact: 'Allow "Alarms & reminders", so the alarm rings on time.',
  volume: 'Your alarm volume is at 0: turn it up, or the alarm will be silent.',
  activity: 'Allow "Physical activity" to also use Google\'s sleep detection (optional).',
};
const REASONS = {
  movement: 'You were moving: a good moment to wake up.',
  sleepapi: 'Your sleep looked light: a good moment to wake up.',
  end: 'End of your window.',
  snooze: 'Snooze is over.',
};

// Called at start-up and when the app comes back: saves a finished night as sleep (like "Good morning").
export function saveFinishedNight() {
  if (!A()) return null;
  const n = json(A().lastNight());
  if (!n) return null;
  const wake = new Date(n.wakeMs);
  if (n.wakeMs - n.startMs >= 60 * 60000) {
    updateEntry(dateKey(wake), { bedtime: hhmm(new Date(n.startMs)), wakeTime: hhmm(wake) });
  }
  updateSettings({ pendingBedtime: null, lastAlarmNight: n });
  A().clearLastNight();
  toast('Good morning! Your sleep is saved.');
  return n;
}

export function render(root) {
  if (!A()) {
    root.innerHTML = `
      <h1>⏰ Smart alarm</h1>
      <section class="card"><p>The smart alarm needs the Android app: a website cannot ring when the phone is locked
        or use the motion sensor all night.</p></section>`;
    return;
  }

  function draw() {
    saveFinishedNight();
    const st = json(A().status()) || {};
    const s = getSettings();
    const to = s.alarmTo || s.wakeTime || '07:30';
    const from = s.alarmFrom || minutesToHHMM(toMinutes(to) - 30);
    const problems = (st.problems || []).filter(p => p !== 'activity');
    const optional = (st.problems || []).includes('activity');

    root.innerHTML = `
      <h1>⏰ Smart alarm</h1>
      ${st.active ? `
        <section class="card heavy">
          <h2>🌙 Alarm on</h2>
          <p>It will wake you between <b>${hhmm(new Date(st.fromMs))}</b> and <b>${hhmm(new Date(st.toMs))}</b>, at a moment when you move (light sleep), and at ${hhmm(new Date(st.toMs))} at the latest.</p>
          <p class="muted small">Put the phone on the mattress, near your pillow, plugged in. You can lock it.</p>
          <button class="btn ghost" id="cancel">Turn off the alarm</button>
        </section>` : `
        <p class="muted">Put your phone on the mattress. During your wake-up window, the app watches for a moment of light sleep
          (you move more) and wakes you then: it feels easier than being woken from deep sleep.</p>
        <section class="card">
          <h2>Wake me between</h2>
          <div class="row">
            <label class="field">From <input type="time" id="from" value="${from}"></label>
            <label class="field">To <input type="time" id="to" value="${to}"></label>
          </div>
          <p class="muted small">A window of 30 minutes works well. Never later than the end of the window.</p>
        </section>
        ${problems.length ? `<section class="card heavy"><h2>⚠ Needed for a reliable alarm</h2>
          ${problems.map(p => `<p>${PROBLEMS[p]}</p><button class="btn small" data-fix="${p}">${p === 'volume' ? 'Turn up' : 'Allow'}</button>`).join('')}</section>` : ''}
        ${optional ? `<section class="card soft"><p>${PROBLEMS.activity}</p><button class="btn small ghost" data-fix="activity">Allow</button></section>` : ''}
        <section class="card soft">
          <h2>How it works</h2>
          <ul class="small">
            <li>A normal alarm is always set for the end of your window: you can't oversleep, even if the phone is locked.</li>
            <li>Before that, the motion sensor (and Google's sleep detection, if allowed) looks for a light-sleep moment inside the window.</li>
            <li>The sound starts quietly and gets louder.</li>
            <li>It is an estimate from your movements, not a medical measurement of sleep phases.</li>
          </ul>
        </section>
        <button class="btn primary wide" id="start" ${problems.length ? 'disabled' : ''}>🌙 Start the night</button>`}
      ${s.lastAlarmNight ? lastNightCard(s.lastAlarmNight) : ''}`;

    root.querySelectorAll('[data-fix]').forEach(b => b.addEventListener('click', () => A().fixProblem(b.dataset.fix)));
    root.querySelector('#cancel')?.addEventListener('click', () => {
      if (!confirm('Turn off the alarm? It will not ring.')) return;
      A().cancel(); draw();
    });
    root.querySelector('#start')?.addEventListener('click', () => {
      const f = root.querySelector('#from').value, t = root.querySelector('#to').value;
      if (!f || !t) return;
      // The window is the NEXT time these hours come. If that is almost a day away, the hours are probably wrong.
      const next = new Date(); const [h, m] = f.split(':').map(Number);
      next.setHours(h, m, 0, 0); if (next <= new Date()) next.setDate(next.getDate() + 1);
      if (next - Date.now() > 16 * 3600000 &&
          !confirm(`This window starts in ${Math.round((next - Date.now()) / 3600000)} hours (${f} tomorrow). Start anyway?`)) return;
      const r = json(A().start(f, t));
      if (!r?.ok) { toast('The window must be 2 hours or less.'); return; }
      updateSettings({ alarmFrom: f, alarmTo: t, pendingBedtime: { time: hhmm(), at: Date.now() } });
      draw();
    });
  }

  const previous = window.onAndroidResume;
  window.onAndroidResume = draw;
  draw();
  return () => { window.onAndroidResume = previous; };
}

// Morning chart: movement per 5 minutes, from bedtime to wake-up.
function lastNightCard(n) {
  const m = n.movement || [];
  const max = Math.max(1, ...m);
  const bars = m.map(v => `<span style="height:${Math.max(2, Math.round(v / max * 100))}%"></span>`).join('');
  const calm = m.filter(v => v <= max * 0.1).length;
  return `
    <section class="card">
      <h2>Last night</h2>
      <p>${hhmm(new Date(n.startMs))} → ${hhmm(new Date(n.wakeMs))} · ${REASONS[n.reason] || ''}</p>
      ${m.length ? `<div class="move-chart" role="img" aria-label="Movement during the night">${bars}</div>
        <p class="muted small">Movement during the night. Calm periods: about ${Math.round(calm * 5 / 60 * 10) / 10} h.</p>` : ''}
    </section>`;
}
