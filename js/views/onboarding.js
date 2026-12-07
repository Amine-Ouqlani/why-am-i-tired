// F1 – Onboarding and consent.
// 3 short explanation screens, then consent + basic setup.
// No data can be saved before the user ticks the consent box.

import { updateSettings } from '../store.js';
import { navigate } from '../util.js';
import { LANGS, getLang, setLang } from '../i18n.js';

const SLIDES = [
  {
    icon: '🌙',
    title: 'Find out what really affects you',
    text: 'Every evening, a 30-second check-in: sleep, mood, stress, coffee, meals, water, activity and time with others. '
        + 'After two weeks, the app shows you patterns in <b>your own</b> data and suggests one habit to test for a week.',
  },
  {
    icon: '🩺',
    title: 'Not a medical app',
    text: 'This is a well-being and prevention tool. It never gives a diagnosis or treatment. '
        + 'If you are struggling, the <b>Need help?</b> button is always one tap away.',
  },
  {
    icon: '🔒',
    title: 'Your data stays on your phone',
    text: 'No account, no server, no tracking. You can export or delete all your data at any time in Settings.',
  },
];

export function render(root) {
  let step = 0;

  function draw() {
    if (step < SLIDES.length) {
      const s = SLIDES[step];
      root.innerHTML = `
        <section class="onboard">
          ${step === 0 ? `<div class="seg lang-pick" id="lang">${Object.entries(LANGS).map(([k, v]) =>
            `<button type="button" data-lang="${k}" lang="${k}" translate="no" class="${getLang() === k ? 'sel' : ''}">${v}</button>`).join('')}</div>` : ''}
          <div class="onboard-icon" aria-hidden="true">${s.icon}</div>
          <h1>${s.title}</h1>
          <p>${s.text}</p>
          <div class="dots">${SLIDES.map((_, i) => `<span class="${i === step ? 'on' : ''}"></span>`).join('')}<span></span></div>
          <button class="btn primary wide" id="next">Next</button>
          ${step > 0 ? '<button class="btn ghost wide" id="back">Back</button>' : ''}
        </section>`;
      root.querySelector('#next').onclick = () => { step++; draw(); };
      root.querySelector('#lang')?.addEventListener('click', ev => {
        const b = ev.target.closest('[data-lang]');
        if (b && b.dataset.lang !== getLang()) { setLang(b.dataset.lang); location.reload(); }
      });
      root.querySelector('#back')?.addEventListener('click', () => { step--; draw(); });
      return;
    }

    root.innerHTML = `
      <section class="onboard">
        <h1>Before we start</h1>
        <form id="setup" class="form">
          <label>First name <span class="muted">(optional, stays on your phone)</span>
            <input type="text" name="firstName" maxlength="30" autocomplete="given-name">
          </label>
          <label>Usual wake-up time
            <input type="time" name="wakeTime" value="07:30" required>
          </label>
          <label>Check-in reminder time
            <input type="time" name="reminderTime" value="21:30" required>
          </label>
          <label class="check">
            <input type="checkbox" name="consent" required>
            <span>I understand this app is not medical, and I agree that my answers
            (including mood and stress) are stored on this phone only.</span>
          </label>
          <button class="btn primary wide" type="submit">Start</button>
          <button class="btn ghost wide" type="button" id="back">Back</button>
        </form>
      </section>`;
    root.querySelector('#back').onclick = () => { step--; draw(); };
    root.querySelector('#setup').onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      if (!f.get('consent')) return;
      updateSettings({
        consentDate: new Date().toISOString(),
        firstName: String(f.get('firstName') || '').trim(), // escaped when displayed
        wakeTime: f.get('wakeTime'),
        reminderTime: f.get('reminderTime'),
      });
      navigate('#/home');
    };
  }

  draw();
}
