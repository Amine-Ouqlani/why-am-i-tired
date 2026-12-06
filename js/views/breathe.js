// F14 – Breathing exercise: an animated circle that grows (breathe in) and shrinks (breathe out).

const PATTERNS = {
  calm: { label: 'Calm breathing (4 – 4)', inhale: 4, exhale: 4 },
  long: { label: 'Longer exhale (4 – 6)', inhale: 4, exhale: 6 },
};
const DURATIONS = [1, 3, 5]; // minutes

export function render(root) {
  let pattern = 'long';
  let minutes = 3;
  let timers = [];

  function stopTimers() {
    timers.forEach(clearTimeout);
    timers.forEach(clearInterval);
    timers = [];
  }

  function drawSetup() {
    stopTimers();
    root.innerHTML = `
      <h1>Breathe</h1>
      <p class="muted">A few slow breaths can help you calm down before an exam or before sleeping.</p>
      <section class="card">
        <h2>Pattern</h2>
        <div class="seg col" id="pattern">
          ${Object.entries(PATTERNS).map(([k, p]) =>
            `<button type="button" data-value="${k}" class="${k === pattern ? 'sel' : ''}">${p.label}</button>`).join('')}
        </div>
        <h2>Duration</h2>
        <div class="seg" id="duration">
          ${DURATIONS.map(d => `<button type="button" data-value="${d}" class="${d === minutes ? 'sel' : ''}">${d} min</button>`).join('')}
        </div>
      </section>
      <button class="btn primary wide" id="start">Start</button>`;

    root.querySelector('#pattern').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      pattern = b.dataset.value; drawSetup();
    };
    root.querySelector('#duration').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      minutes = Number(b.dataset.value); drawSetup();
    };
    root.querySelector('#start').onclick = drawExercise;
  }

  function drawExercise() {
    const p = PATTERNS[pattern];
    const end = Date.now() + minutes * 60 * 1000;
    root.innerHTML = `
      <section class="breathe">
        <div class="circle-wrap"><div class="circle" id="circle"></div></div>
        <p class="phase" id="phase" aria-live="polite">Get ready…</p>
        <p class="muted" id="remaining"></p>
        <button class="btn ghost" id="stop">Stop</button>
      </section>`;
    const circle = root.querySelector('#circle');
    const phase = root.querySelector('#phase');
    const remaining = root.querySelector('#remaining');
    root.querySelector('#stop').onclick = drawSetup;

    function tick() {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      remaining.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`;
    }
    tick();
    timers.push(setInterval(tick, 1000));

    function inhale() {
      if (Date.now() >= end) return finish();
      phase.textContent = 'Breathe in…';
      circle.style.transitionDuration = p.inhale + 's';
      circle.classList.add('big');
      timers.push(setTimeout(exhale, p.inhale * 1000));
    }
    function exhale() {
      phase.textContent = 'Breathe out…';
      circle.style.transitionDuration = p.exhale + 's';
      circle.classList.remove('big');
      timers.push(setTimeout(inhale, p.exhale * 1000));
    }
    function finish() {
      stopTimers();
      root.innerHTML = `
        <section class="breathe">
          <h1>Well done</h1>
          <p>You took ${minutes} minute${minutes > 1 ? 's' : ''} for yourself.</p>
          <a class="btn primary" href="#/home">Back home</a>
          <button class="btn ghost" id="again">Again</button>
        </section>`;
      root.querySelector('#again').onclick = drawSetup;
    }
    timers.push(setTimeout(inhale, 1500));
  }

  drawSetup();
  return stopTimers; // called by the router when leaving this screen
}
