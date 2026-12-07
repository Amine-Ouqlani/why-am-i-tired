// F2 – Daily check-in (target: 30 seconds) + F3 manual sleep times.
// Opened as #/checkin (today) or #/checkin?date=YYYY-MM-DD (past days, editable for EDITABLE_DAYS days).

import { getEntry, saveEntry, experimentOn } from '../store.js';
import { EXPERIMENTS } from '../insights.js';
import { esc, dateKey, daysBetween, fmtDate, toast, navigate } from '../util.js';
import { EDITABLE_DAYS } from '../config.js';

const SCALES = [
  { field: 'sleepQuality', label: 'How well did you sleep last night?', faces: ['😫', '😕', '😐', '🙂', '😴'], low: 'Very badly', high: 'Very well' },
  { field: 'mood', label: 'Your mood today', faces: ['😞', '😕', '😐', '🙂', '😄'], low: 'Very low', high: 'Very good' },
  { field: 'stress', label: 'Your stress today', faces: ['😌', '🙂', '😐', '😟', '😰'], low: 'Calm', high: 'Very stressed' },
];

const SPORTS = ['', 'Walking', 'Running', 'Cycling', 'Gym', 'Team sport', 'Swimming', 'Dance', 'Climbing', 'Other'];
const NAPS = [[0, 'No'], [20, '~20 min'], [45, '~45 min'], [90, '1h30+']];

const YES_NO = [
  { field: 'regularMeals', label: 'Did you eat regular meals today?' },
  { field: 'active', label: 'Were you physically active today? (walk, sport, 20 min+)' },
  { field: 'social', label: 'Did you spend real time with someone today?' },
];

export function render(root, params) {
  const today = dateKey();
  const date = params.date || today;
  const age = daysBetween(date, today);

  if (Number.isNaN(age) || age < 0 || age > EDITABLE_DAYS) {
    root.innerHTML = `
      <h1>Check-in</h1>
      <p class="muted">Only today and the last ${EDITABLE_DAYS} days can be edited.</p>
      <a class="btn" href="#/checkin">Go to today's check-in</a>`;
    return;
  }

  // Working copy: nothing is saved until the user taps "Save".
  const e = getEntry(date);
  const hadCaffeine = e.lastCaffeine != null;
  const exp = experimentOn(date); // F7: is an experiment running on this day?

  root.innerHTML = `
    <h1>${date === today ? "Today's check-in" : 'Check-in – ' + esc(fmtDate(date))}</h1>
    <form id="ci" class="form" novalidate>

      <fieldset class="group">
        <legend>Last night's sleep</legend>
        <div class="row">
          <label>Bedtime <input type="time" name="bedtime" value="${e.bedtime ?? ''}"></label>
          <label>Wake-up <input type="time" name="wakeTime" value="${e.wakeTime ?? ''}"></label>
        </div>
      </fieldset>

      <fieldset class="group">
        <legend>Did you use your phone in bed last night?</legend>
        <div class="seg" data-field="phoneInBed">
          <button type="button" data-value="true" class="${e.phoneInBed === true ? 'sel' : ''}">Yes</button>
          <button type="button" data-value="false" class="${e.phoneInBed === false ? 'sel' : ''}">No</button>
        </div>
      </fieldset>

      ${SCALES.map(s => `
        <fieldset class="group">
          <legend>${s.label}</legend>
          <div class="scale" data-field="${s.field}" role="radiogroup">
            ${s.faces.map((f, i) => `
              <button type="button" role="radio" aria-checked="${e[s.field] === i + 1}"
                      aria-label="${i + 1} out of 5" data-value="${i + 1}"
                      class="${e[s.field] === i + 1 ? 'sel' : ''}">${f}<small>${i + 1}</small></button>`).join('')}
          </div>
          <div class="scale-ends"><span>${s.low}</span><span>${s.high}</span></div>
        </fieldset>`).join('')}

      <fieldset class="group">
        <legend>Caffeine today (coffee, tea, energy drink)</legend>
        <div class="seg" data-field="caffeine">
          <button type="button" data-value="no" class="${hadCaffeine ? '' : 'sel'}">None</button>
          <button type="button" data-value="yes" class="${hadCaffeine ? 'sel' : ''}">Yes</button>
        </div>
        <label class="caffeine-time" ${hadCaffeine ? '' : 'hidden'}>Time of the last one
          <input type="time" name="lastCaffeine" value="${e.lastCaffeine ?? ''}">
        </label>
      </fieldset>

      ${YES_NO.map(q => `
        <fieldset class="group">
          <legend>${q.label}</legend>
          <div class="seg" data-field="${q.field}">
            <button type="button" data-value="true" class="${e[q.field] === true ? 'sel' : ''}">Yes</button>
            <button type="button" data-value="false" class="${e[q.field] === false ? 'sel' : ''}">No</button>
          </div>
        </fieldset>`).join('')}

      <fieldset class="group sport" ${e.active === true ? '' : 'hidden'}>
        <legend>What did you do? <span class="muted">(optional)</span></legend>
        <div class="row">
          <label>Activity
            <select name="sportType">
              ${SPORTS.map(x => `<option ${e.sportType === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select></label>
          <label>Minutes <input type="number" name="sportMinutes" min="0" max="600" step="5" inputmode="numeric"
                 value="${e.sportMinutes || ''}" placeholder="30"></label>
        </div>
      </fieldset>

      <fieldset class="group">
        <legend>Did you nap today?</legend>
        <div class="seg" data-field="napMinutes">
          ${NAPS.map(([v, l]) => `<button type="button" data-value="${v}" class="${e.napMinutes === v ? 'sel' : ''}">${l}</button>`).join('')}
        </div>
      </fieldset>

      <fieldset class="group">
        <legend>Water (glasses)</legend>
        <div class="stepper">
          <button type="button" class="btn small ghost" data-step="-1" aria-label="One less">−</button>
          <output id="water">${e.water}</output>
          <button type="button" class="btn small" data-step="1" aria-label="One more">+</button>
        </div>
      </fieldset>

      ${exp ? `
        <fieldset class="group exp">
          <legend>Did you follow your experiment today? (${EXPERIMENTS[exp.type].title})</legend>
          <div class="seg" data-field="experimentAdherence">
            ${[['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']].map(([v, l]) =>
              `<button type="button" data-value="${v}" class="${e.experimentAdherence === v ? 'sel' : ''}">${l}</button>`).join('')}
          </div>
        </fieldset>` : ''}

      <fieldset class="group">
        <legend>One good thing about today <span class="muted">(optional)</span></legend>
        <input type="text" name="goodThing" maxlength="140" value="${esc(e.goodThing)}" placeholder="e.g. Lunch with Sara in the sun">
      </fieldset>

      <fieldset class="group">
        <legend>Journal <span class="muted">(optional, private)</span></legend>
        <textarea name="note" rows="3" maxlength="1000" placeholder="Anything on your mind today…">${esc(e.note || '')}</textarea>
        <p class="muted small">Stays on this phone only. Never shared, never in the anonymous results.</p>
      </fieldset>

      <p class="error" id="err" role="alert"></p>
      <button class="btn primary wide" type="submit">Save check-in</button>
    </form>`;

  const form = root.querySelector('#ci');
  const values = {
    sleepQuality: e.sleepQuality, mood: e.mood, stress: e.stress,
    regularMeals: e.regularMeals, active: e.active, social: e.social,
    caffeine: hadCaffeine ? 'yes' : 'no', water: e.water,
    experimentAdherence: e.experimentAdherence,
    phoneInBed: e.phoneInBed, napMinutes: e.checkinDone ? e.napMinutes : null,
  };

  // One click handler for all the buttons of the form (event delegation).
  form.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[type="button"]');
    if (!btn) return;
    const group = btn.closest('[data-field]');
    if (group) {
      const field = group.dataset.field;
      const raw = btn.dataset.value;
      values[field] = (field === 'caffeine' || field === 'experimentAdherence') ? raw : raw === 'true' ? true : raw === 'false' ? false : Number(raw);
      group.querySelectorAll('button').forEach(b => {
        b.classList.toggle('sel', b === btn);
        if (b.getAttribute('role') === 'radio') b.setAttribute('aria-checked', String(b === btn));
      });
      if (field === 'active') root.querySelector('.sport').hidden = values.active !== true;
      if (field === 'caffeine') {
        root.querySelector('.caffeine-time').hidden = raw !== 'yes';
      }
    }
    if (btn.dataset.step) {
      values.water = Math.max(0, Math.min(30, values.water + Number(btn.dataset.step)));
      root.querySelector('#water').textContent = values.water;
    }
  });

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const bedtime = f.get('bedtime') || null;
    const wakeTime = f.get('wakeTime') || null;
    const lastCaffeine = values.caffeine === 'yes' ? (f.get('lastCaffeine') || null) : null;

    const missing = [];
    if (!values.sleepQuality) missing.push('sleep quality');
    if (!values.mood) missing.push('mood');
    if (!values.stress) missing.push('stress');
    if (values.regularMeals == null) missing.push('meals');
    if (values.active == null) missing.push('activity');
    if (values.social == null) missing.push('time with someone');
    if (values.phoneInBed == null) missing.push('phone in bed');
    if (values.napMinutes == null) missing.push('nap');
    if (exp && !values.experimentAdherence) missing.push('your experiment');
    const err = root.querySelector('#err');
    if (missing.length) { err.textContent = 'Please answer: ' + missing.join(', ') + '.'; return; }
    if (Boolean(bedtime) !== Boolean(wakeTime)) { err.textContent = 'Please give both bedtime and wake-up time, or neither.'; return; }
    if (values.caffeine === 'yes' && !lastCaffeine) { err.textContent = 'Please give the time of your last caffeine.'; return; }

    saveEntry({
      ...e,
      bedtime, wakeTime, lastCaffeine,
      caffeineCount: lastCaffeine ? Math.max(1, e.caffeineCount) : 0,
      sleepQuality: values.sleepQuality, mood: values.mood, stress: values.stress,
      regularMeals: values.regularMeals, active: values.active, social: values.social,
      water: values.water,
      phoneInBed: values.phoneInBed,
      napMinutes: values.napMinutes,
      sportType: values.active ? String(f.get('sportType') || '') : '',
      sportMinutes: values.active ? Math.max(0, Math.min(600, Number(f.get('sportMinutes')) || 0)) : 0,
      note: String(f.get('note') || '').trim(),
      experimentAdherence: exp ? values.experimentAdherence : null,
      goodThing: String(f.get('goodThing') || '').trim(),
      checkinDone: true,
    });
    toast('Check-in saved. Thank you!');
    navigate('#/home');
  });
}
