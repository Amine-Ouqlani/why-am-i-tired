// Smart alarm – bedside mode.
// The app stays open on the nightstand (screen kept on, dark). It wakes you gently, with a slowly rising
// sound and a brightening screen, at the end of a 90-min sleep cycle inside the window you choose.
// It cannot measure sleep phases: cycles are counted from the moment you start the alarm.

import { getSettings, updateSettings, updateEntry } from '../store.js';
import { smartWake, minutesToHHMM, bedtimeOptions } from '../schedule.js';
import { hhmm, dateKey, toast, toMinutes } from '../util.js';

const RUN_KEY = 'whyamitired.alarm';   // kept in sessionStorage so a screen change does not lose it
const SNOOZE_MIN = 5;
const LIGHT_MIN = 10;                  // the screen starts to brighten 10 min before the alarm
const RING_MAX_MS = 15 * 60000;        // the sound stops by itself after 15 min

const clock = ms => hhmm(new Date(ms));

export function render(root) {
  let timer = null, wakeLock = null, audio = null, chime = null, ringingSince = null;

  // ---------- setup screen ----------
  function drawSetup() {
    const s = getSettings();
    const to = s.alarmTo || s.wakeTime || '07:30';
    const from = s.alarmFrom || minutesToHHMM(toMinutes(to) - 45);
    root.innerHTML = `
      <h1>⏰ Smart alarm</h1>
      <p class="muted">Waking up at the end of a sleep cycle (about 90 minutes) feels easier than in the middle of one.
        Choose a window: the alarm rings at the best moment inside it, never later.</p>

      <section class="card">
        <h2>Wake me between</h2>
        <div class="row">
          <label class="field">From <input type="time" id="from" value="${from}"></label>
          <label class="field">To <input type="time" id="to" value="${to}"></label>
        </div>
        <p id="preview" class="big-note"></p>
      </section>

      <section class="card soft">
        <h2>How it works</h2>
        <ul class="small">
          <li>Leave the app open on your nightstand, plugged in. The screen stays on but very dark.</li>
          <li>About ${LIGHT_MIN} minutes before, the screen slowly gets brighter, like a sunrise.</li>
          <li>Then a soft sound gets louder little by little.</li>
          <li>Turn the volume up and the silent mode off. On iPhone, don't lock the screen.</li>
          <li>The phone cannot see your sleep phases: cycles are counted from the moment you tap Start.</li>
          <li>For an important morning (exam!), also set your phone's normal alarm as a backup.</li>
        </ul>
        <button class="btn ghost small" id="test">🔊 Test the sound</button>
      </section>

      <button class="btn primary wide" id="start">🌙 Start the night</button>`;

    const preview = () => {
      const f = root.querySelector('#from').value, t = root.querySelector('#to').value;
      if (!f || !t) return;
      const r = smartWake(Date.now(), f, t);
      const h = Math.round((r.wakeMs - Date.now()) / 6e5) / 10;
      root.querySelector('#preview').innerHTML = r.onCycle
        ? `If you go to bed now: alarm at <b>${clock(r.wakeMs)}</b>, after ${r.cycles} sleep cycles (about ${String(h)} h).`
        : `If you go to bed now, no cycle ends in this window: alarm at <b>${clock(r.wakeMs)}</b> (end of the window). A wider window (45–60 minutes) gives more chances.`
          + `<br><span class="muted small">To wake up at the end of a cycle at ${t}, go to bed at ${bedtimeOptions(t).map(o => o.bedtime).join(' or ')}.</span>`;
    };
    root.querySelectorAll('input[type=time]').forEach(i => i.addEventListener('input', preview));
    preview();

    root.querySelector('#test').addEventListener('click', () => {
      unlockAudio();
      playChime(0.25);
    });
    root.querySelector('#start').addEventListener('click', () => {
      const f = root.querySelector('#from').value, t = root.querySelector('#to').value;
      if (!f || !t) return;
      updateSettings({ alarmFrom: f, alarmTo: t });
      const startMs = Date.now();
      const r = smartWake(startMs, f, t);
      sessionStorage.setItem(RUN_KEY, JSON.stringify({ wakeMs: r.wakeMs, startMs }));
      // Same as the "Good night" button, so the sleep is saved in the morning.
      if (!getSettings().pendingBedtime) updateSettings({ pendingBedtime: { time: hhmm(), at: startMs } });
      unlockAudio();
      keepAwake();
      drawNight();
    });
  }

  // ---------- night screen ----------
  function run() { try { return JSON.parse(sessionStorage.getItem(RUN_KEY)); } catch { return null; } }

  function drawNight() {
    document.body.classList.add('night-mode');
    root.innerHTML = `
      <div class="night" id="night">
        <p class="night-clock" id="nclock"></p>
        <p class="night-sub" id="nsub"></p>
        <div class="night-actions" id="nact"></div>
      </div>`;
    // After a reload the browser blocks sound until the first tap.
    root.querySelector('#night').addEventListener('click', unlockAudio);
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
  }

  function tick() {
    const r = run(); if (!r) return;
    const now = Date.now();
    const left = r.wakeMs - now;
    root.querySelector('#nclock').textContent = hhmm();
    const night = root.querySelector('#night');
    // Sunrise: 0 → 1 during the last LIGHT_MIN minutes.
    const light = Math.max(0, Math.min(1, 1 - left / (LIGHT_MIN * 60000)));
    night.style.setProperty('--sun', light.toFixed(3));

    const act = root.querySelector('#nact');
    if (left > 0) {
      root.querySelector('#nsub').textContent = `Alarm at ${clock(r.wakeMs)} · sleep well`;
      if (act.dataset.state !== 'wait') {
        act.dataset.state = 'wait';
        act.innerHTML = '<button class="btn ghost small" id="cancel">Stop the alarm</button>';
        act.querySelector('#cancel').addEventListener('click', () => {
          if (!confirm('Stop the alarm? It will not ring.')) return;
          finish(false);
        });
      }
      return;
    }
    // Ringing
    if (ringingSince == null) ringingSince = now;
    root.querySelector('#nsub').textContent = 'Good morning ☀';
    if (act.dataset.state !== 'ring') {
      act.dataset.state = 'ring';
      act.innerHTML = `
        <button class="btn primary" id="up">☀ I'm up</button>
        <button class="btn ghost" id="snooze">Snooze ${SNOOZE_MIN} min</button>`;
      act.querySelector('#up').addEventListener('click', () => finish(true));
      act.querySelector('#snooze').addEventListener('click', () => {
        stopSound();
        ringingSince = null;
        sessionStorage.setItem(RUN_KEY, JSON.stringify({ ...r, wakeMs: Date.now() + SNOOZE_MIN * 60000 }));
        tick();
      });
    }
    if (now - ringingSince > RING_MAX_MS) { stopSound(); return; }
    if (!chime) startSound(now - ringingSince);
  }

  function finish(wokeUp) {
    stopAll();
    sessionStorage.removeItem(RUN_KEY);
    const pending = getSettings().pendingBedtime;
    if (wokeUp && pending && Date.now() - pending.at >= 60 * 60000) {
      updateEntry(dateKey(), { bedtime: pending.time, wakeTime: hhmm() });
      updateSettings({ pendingBedtime: null });
      toast('Good morning! Your sleep is saved.');
      location.hash = '#/home';
      return;
    }
    if (!wokeUp) { updateSettings({ pendingBedtime: null }); toast('Alarm stopped.'); }
    drawSetup();
  }

  // ---------- sound (Web Audio: no sound file to download) ----------
  function unlockAudio() {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  }

  function playChime(volume) {
    if (!audio) return;
    const t0 = audio.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {          // C – E – G, soft bell
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t = t0 + i * 0.35;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 1.7);
    });
  }

  function startSound(alreadyMs) {
    unlockAudio();
    const begin = Date.now() - alreadyMs;
    const ring = () => {
      // Volume rises from 5 % to 60 % over 2 minutes.
      const k = Math.min(1, (Date.now() - begin) / 120000);
      playChime(0.05 + 0.55 * k);
    };
    ring();
    chime = setInterval(ring, 3000);
  }

  function stopSound() { clearInterval(chime); chime = null; }

  // ---------- keep the screen on ----------
  async function keepAwake() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
  }
  const onVisible = () => { if (document.visibilityState === 'visible' && run()) { keepAwake(); unlockAudio(); } };
  document.addEventListener('visibilitychange', onVisible);

  function stopAll() {
    clearInterval(timer); timer = null;
    stopSound();
    wakeLock?.release?.(); wakeLock = null;
    document.body.classList.remove('night-mode');
  }

  if (run()) { drawNight(); keepAwake(); } else drawSetup();

  return () => {
    stopAll();
    document.removeEventListener('visibilitychange', onVisible);
    audio?.close?.();
  };
}

