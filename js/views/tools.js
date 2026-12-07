// Tools screen: F9 exam dates + study-break timer, F12 bedtime calculator, links to breathing and good things.

import { getExams, addExam, removeExam, getSettings, updateSettings, addStudyBlock, rateStudyBlock } from '../store.js';
import { upcomingExams, bedtimeOptions, studyTimerState, BREAK_TIPS } from '../schedule.js';
import { timer, startTimer, stopTimer, setPendingFocus } from '../timer.js';
import { esc, dateKey, fmtDate, toast, hhmm } from '../util.js';

const TIMER_PRESETS = [[25, 5], [50, 10], [90, 15]];

export function render(root) {
  let tick = null, lastKey = null;

  // M7 #14: after each study block, one tap to rate your focus.
  function focusHTML() {
    if (!timer.pendingFocus) return '';
    return `<div class="focus-ask"><p><b>How focused were you in that block?</b></p>
      <div class="scale" id="focusRate">${['😵', '😕', '😐', '🙂', '🎯'].map((f, i) =>
        `<button type="button" data-focus="${i + 1}" aria-label="${i + 1} out of 5">${f}<small>${i + 1}</small></button>`).join('')}</div>
      <button type="button" class="btn small ghost" id="skipFocus">Skip</button></div>`;
  }

  function timerHTML() {
    if (!timer.running) {
      const s = getSettings();
      return `
        <p class="muted small">Work in focused blocks with real breaks. The app tells you when to stop.</p>
        <div class="seg" id="presets">
          ${TIMER_PRESETS.map(([w, b]) => `<button type="button" data-w="${w}" data-b="${b}"
              class="${s.studyWork === w && s.studyBreak === b ? 'sel' : ''}">${w} / ${b} min</button>`).join('')}
        </div>
        <button class="btn primary wide" id="startTimer">Start studying</button>
        ${focusHTML()}
        <a class="btn small ghost wide" href="#/study">My study stats</a>`;
    }
    const st = studyTimerState(timer.startMs, Date.now(), timer.work, timer.brk);
    const m = Math.floor(st.remainingMs / 60000), sec = Math.floor(st.remainingMs / 1000) % 60;
    const tip = BREAK_TIPS[(st.round - 1) % BREAK_TIPS.length];
    return `
      <div class="timer ${st.phase}">
        <p class="timer-phase">${st.phase === 'work' ? `Focus · block ${st.round}` : 'Break time'}</p>
        <p class="timer-clock">${m}:${String(sec).padStart(2, '0')}</p>
        ${st.phase === 'break' ? `<p><b>Tip:</b> ${tip}</p>` : '<p class="muted small">Phone face down, notifications off.</p>'}
      </div>
      ${focusHTML()}
      <button class="btn ghost wide" id="stopTimer">Stop</button>`;
  }

  function draw() {
    const today = dateKey();
    const s = getSettings();
    const exams = upcomingExams(getExams(), today);
    const options = bedtimeOptions(s.wakeTime);

    root.innerHTML = `
      <h1>Tools</h1>

      <section class="card">
        <h2>📚 Study-break timer</h2>
        <div id="timerBox">${timerHTML()}</div>
      </section>

      <section class="card">
        <h2>📅 My exams</h2>
        ${exams.length ? `<ul class="exam-list">${exams.map(e => `
          <li><div><b>${esc(fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${e.time ? ' · ' + e.time : ''}</b>
            ${e.label ? `<br><span class="muted small" translate="no">${esc(e.label)}</span>` : ''}</div>
            <button class="btn small ghost" data-del="${e.id}" aria-label="Delete this exam">✕</button></li>`).join('')}</ul>`
          : '<p class="muted">No upcoming exam. Add your exam dates: the app will remind you to sleep well the night before, and compare your exam weeks with normal weeks.</p>'}
        <form id="examForm" class="form">
          <div class="row">
            <label>Date <input type="date" name="date" min="${today}" required></label>
            <label>Time <span class="muted small">(optional)</span><input type="time" name="time"></label>
          </div>
          <label>Subject <span class="muted small">(optional)</span><input type="text" name="label" maxlength="40" placeholder="e.g. Maths"></label>
          <button class="btn" type="submit">Add exam</button>
        </form>
      </section>

      <section class="card">
        <h2>🌙 Bedtime calculator</h2>
        <form id="bedForm" class="form">
          <label>I want to wake up at <input type="time" name="wake" value="${s.wakeTime}" required></label>
        </form>
        <div id="bedOptions">${bedHTML(options, s.chosenBedtime)}</div>
        <p class="muted small">Based on sleep cycles of about 90 minutes plus ~15 minutes to fall asleep.
        It's a guide, not a precise measure: everyone is different.</p>
        <label class="check"><input type="checkbox" id="windDown" ${s.windDown ? 'checked' : ''} ${s.chosenBedtime ? '' : 'disabled'}>
          <span>Remind me to wind down 30 minutes before ${s.chosenBedtime ? 'my bedtime (' + s.chosenBedtime + ')' : 'my bedtime (choose one first)'}</span></label>
      </section>

      <section class="card">
        <h2>More</h2>
        <div class="row">
          <a class="btn" href="#/alarm">⏰ Smart alarm</a>
          <a class="btn" href="#/breathe">◯ Breathing exercise</a>
          <a class="btn" href="#/goodthings">✿ My good things</a>
          <a class="btn" href="#/planner">🗓 Planner</a>
          <a class="btn" href="#/study">📈 Study stats</a>
        </div>
      </section>`;

    bind();
  }

  function bedHTML(options, chosen) {
    return `<div class="bed-options">${options.map(o => `
      <button type="button" class="bed-option ${chosen === o.bedtime ? 'sel' : ''}" data-bed="${o.bedtime}">
        <span class="big">${o.bedtime}</span>
        <span class="muted small">${o.cycles} cycles · ${o.sleepHours} h of sleep</span>
        <span class="small">${chosen === o.bedtime ? '✓ My bedtime' : 'Choose'}</span>
      </button>`).join('')}</div>`;
  }

  function bindTimer() {
    root.querySelector('#presets')?.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      updateSettings({ studyWork: Number(b.dataset.w), studyBreak: Number(b.dataset.b) });
      root.querySelector('#timerBox').innerHTML = timerHTML(); bindTimer();
    });
    root.querySelector('#startTimer')?.addEventListener('click', () => {
      const s = getSettings();
      startTimer(s.studyWork, s.studyBreak);
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      root.querySelector('#timerBox').innerHTML = timerHTML(); bindTimer();
    });
    root.querySelector('#focusRate')?.addEventListener('click', ev => {
      const b = ev.target.closest('[data-focus]'); if (!b) return;
      rateStudyBlock(timer.pendingFocus, Number(b.dataset.focus)); setPendingFocus(null);
      toast('Thanks! Focus saved.');
      root.querySelector('#timerBox').innerHTML = timerHTML(); bindTimer();
    });
    root.querySelector('#skipFocus')?.addEventListener('click', () => {
      setPendingFocus(null); root.querySelector('#timerBox').innerHTML = timerHTML(); bindTimer();
    });
    root.querySelector('#stopTimer')?.addEventListener('click', () => {
      // Save the unfinished work block if it lasted 10 minutes or more.
      const st = studyTimerState(timer.startMs, Date.now(), timer.work, timer.brk);
      const doneMin = Math.floor((timer.work * 60000 - st.remainingMs) / 60000);
      if (st.phase === 'work' && doneMin >= 10) {
        const startAt = new Date(Date.now() - doneMin * 60000);
        setPendingFocus(addStudyBlock({ date: dateKey(startAt), start: hhmm(startAt), minutes: doneMin }).id);
      }
      stopTimer();
      root.querySelector('#timerBox').innerHTML = timerHTML(); bindTimer();
    });
  }

  function bind() {
    bindTimer();
    root.querySelector('#examForm').onsubmit = ev => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      addExam({ date: f.get('date'), time: f.get('time'), label: f.get('label') });
      toast('Exam added');
      draw();
    };
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (!confirm('Delete this exam?')) return;
      removeExam(b.dataset.del); draw();
    });
    const wakeInput = root.querySelector('[name=wake]');
    wakeInput.oninput = () => {
      if (!wakeInput.value) return;
      root.querySelector('#bedOptions').innerHTML = bedHTML(bedtimeOptions(wakeInput.value), getSettings().chosenBedtime);
    };
    root.querySelector('#bedOptions').addEventListener('click', ev => {
      const b = ev.target.closest('[data-bed]'); if (!b) return;
      updateSettings({ chosenBedtime: b.dataset.bed, wakeTime: wakeInput.value || getSettings().wakeTime });
      toast('Bedtime set to ' + b.dataset.bed);
      draw();
    });
    root.querySelector('#windDown').onchange = ev => {
      updateSettings({ windDown: ev.target.checked });
      if (ev.target.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    };
  }

  draw();
  // Refresh the clock every second while the timer runs and this screen is shown.
  tick = setInterval(() => {
    if (!timer.running) return;
    const box = root.querySelector('#timerBox'); if (!box) return;
    const st = studyTimerState(timer.startMs, Date.now(), timer.work, timer.brk);
    const key = st.phase + st.round + timer.pendingFocus;
    if (key !== lastKey) { lastKey = key; box.innerHTML = timerHTML(); bindTimer(); return; }
    // Same phase: only the clock text changes, so buttons under your finger are never replaced.
    const m = Math.floor(st.remainingMs / 60000), sec = Math.floor(st.remainingMs / 1000) % 60;
    box.querySelector('.timer-clock').textContent = `${m}:${String(sec).padStart(2, '0')}`;
  }, 1000);
  return () => clearInterval(tick);
}
