// Settings + F16 data management: export CSV, PIN, delete all data, privacy.

import { getSettings, updateSettings, toCSV, deleteAll, checkinCount, allEntries, getExperiments } from '../store.js';
import { anonymousSummary } from '../insights.js';
import { esc, dateKey, toast, navigate } from '../util.js';
import { PIN_SUPPORTED, hashPin, validPin } from '../pin.js';
import { LANGS, getLang, setLang, locale } from '../i18n.js';
import { getDisplay, setDisplay, TEXT_SIZES } from '../display.js';
import { askNotifications, syncNativeReminders } from '../reminders.js';

export function render(root) {
  function draw() {
    const s = getSettings();
    root.innerHTML = `
      <h1>Settings</h1>

      <section class="card">
        <h2>Language</h2>
        <div class="seg" id="lang">${Object.entries(LANGS).map(([k, v]) =>
          `<button type="button" data-lang="${k}" lang="${k}" translate="no" class="${getLang() === k ? 'sel' : ''}">${v}</button>`).join('')}</div>
      </section>

      <section class="card">
        <h2>Display</h2>
        <p class="small">Text size</p>
        <div class="seg" id="textSize">${Object.entries(TEXT_SIZES).map(([k, v]) =>
          `<button type="button" data-size="${k}" class="${getDisplay().size === k ? 'sel' : ''}">${v}</button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="contrast" ${getDisplay().contrast ? 'checked' : ''}>
          <span>High contrast</span></label>
        <label class="check"><input type="checkbox" id="lessMotion" ${getDisplay().lessMotion ? 'checked' : ''}>
          <span>Less motion (no animations)</span></label>
      </section>

      <section class="card">
        <h2>Profile</h2>
        <form id="profile" class="form">
          <label>First name <input type="text" name="firstName" maxlength="30" value="${esc(s.firstName)}"></label>
          <label>Usual wake-up time <input type="time" name="wakeTime" value="${s.wakeTime}" required></label>
          <button class="btn" type="submit">Save</button>
        </form>
      </section>

      <section class="card">
        <h2>PIN lock</h2>
        ${!PIN_SUPPORTED
          ? '<p class="muted">PIN lock needs the app to be opened over https.</p>'
          : s.pinHash
            ? `<p>A PIN is set. The app asks for it each time it is opened.</p>
               <button class="btn ghost" id="removePin">Remove PIN</button>`
            : `<form id="pinForm" class="form">
                 <label>New PIN (4–6 digits)
                   <input type="password" inputmode="numeric" name="pin" maxlength="6" autocomplete="new-password" required></label>
                 <label>Repeat PIN
                   <input type="password" inputmode="numeric" name="pin2" maxlength="6" autocomplete="new-password" required></label>
                 <p class="error" id="pinErr" role="alert"></p>
                 <button class="btn" type="submit">Set PIN</button>
               </form>`}
      </section>

      <section class="card">
        <h2>Alerts</h2>
        <label class="check"><input type="checkbox" id="stressAlert" ${s.stressAlertEnabled ? 'checked' : ''}>
          <span>Show a support message when my stress stays high (4 or 5) for 5 check-ins in a row
          <span class="muted small">(at most once a week)</span></span></label>
      </section>

      <section class="card">
        <h2>Reminders</h2>
        <p id="notifStatus" class="small"></p>
        <div class="rem-row"><label class="check"><input type="checkbox" id="remCheckin" ${s.checkinReminder ? 'checked' : ''}>
          <span>Daily check-in</span></label><input type="time" id="remCheckinTime" value="${s.reminderTime}" aria-label="Check-in reminder time"></div>
        <div class="rem-row"><label class="check"><input type="checkbox" id="remExam" ${s.examReminder ? 'checked' : ''}>
          <span>Evening before an exam</span></label><input type="time" id="remExamTime" value="${s.examReminderTime}" aria-label="Exam reminder time"></div>
        <label class="check"><input type="checkbox" id="remWind" ${s.windDown ? 'checked' : ''} ${s.chosenBedtime ? '' : 'disabled'}>
          <span>Wind-down, 30 min before ${s.chosenBedtime ? 'my bedtime (' + s.chosenBedtime + ')' : 'bedtime (choose one in Tools)'}</span></label>
        <p class="muted small">Honest limit: a web app can only remind you while it is open or running in the background.
        If the phone closed it, the reminder appears the next time you open the app (up to 3 h late, max 3 a day).</p>
      </section>

      <section class="card">
        <h2>Balance Week results</h2>
        <p class="muted small">Help the Balance Week team measure the challenge's impact. This shares only averages and
        experiment results: no name, no text, no dates. You choose where to send it.</p>
        <button class="btn" id="share">Share anonymous results</button>
        <pre class="share-preview" id="sharePreview" hidden></pre>
      </section>

      <section class="card">
        <h2>Your data</h2>
        <p class="muted">${checkinCount()} check-in(s) stored on this phone only.</p>
        <label class="check"><input type="checkbox" id="withText">
          <span>Include my "good things" text in the export</span></label>
        <button class="btn" id="export">Export my data (CSV)</button>
        <hr>
        <button class="btn danger" id="delete">Delete all my data</button>
      </section>

      <section class="card soft">
        <h2>Privacy</h2>
        <ul class="small">
          <li>All your answers stay on this phone. Nothing is sent to a server.</li>
          <li>No account, no advertising, no tracking.</li>
          <li>This app is a well-being tool, not a medical device. It never gives a diagnosis.</li>
          <li>Consent given on ${s.consentDate ? new Date(s.consentDate).toLocaleDateString(locale()) : '–'}.</li>
        </ul>
      </section>
      <p class="muted small center">Why am I tired? · Balance Week · version 0.8 (milestone M8)</p>`;

    root.querySelector('#lang').onclick = ev => {
      const b = ev.target.closest('[data-lang]');
      if (!b || b.dataset.lang === getLang()) return;
      setLang(b.dataset.lang);
      location.reload();
    };
    root.querySelector('#textSize').onclick = ev => {
      const b = ev.target.closest('[data-size]'); if (!b) return;
      setDisplay({ size: b.dataset.size });
      root.querySelectorAll('#textSize button').forEach(x => x.classList.toggle('sel', x === b));
    };
    root.querySelector('#contrast').onchange = ev => setDisplay({ contrast: ev.target.checked });
    root.querySelector('#lessMotion').onchange = ev => setDisplay({ lessMotion: ev.target.checked });
    root.querySelector('#profile').onsubmit = (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      updateSettings({
        firstName: String(f.get('firstName') || '').trim(),
        wakeTime: f.get('wakeTime'),
      });
      toast('Saved');
    };

    root.querySelector('#pinForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const pin = String(f.get('pin')), pin2 = String(f.get('pin2'));
      const err = root.querySelector('#pinErr');
      if (!validPin(pin)) { err.textContent = 'The PIN must be 4 to 6 digits.'; return; }
      if (pin !== pin2) { err.textContent = 'The two PINs are different.'; return; }
      updateSettings({ pinHash: await hashPin(pin) });
      sessionStorage.setItem('unlocked', '1');
      toast('PIN set');
      draw();
    });

    root.querySelector('#removePin')?.addEventListener('click', () => {
      updateSettings({ pinHash: null });
      toast('PIN removed');
      draw();
    });

    const notifStatus = root.querySelector('#notifStatus');
    function showNotifStatus() {
      if (window.AndroidApp) { // the app: Android notifications, even when the app is closed
        notifStatus.innerHTML = window.AndroidApp.notificationsAllowed() ? '✓ Notifications are allowed.'
          : '<button class="btn small" id="askNotif">Allow notifications</button>';
        root.querySelector('#askNotif')?.addEventListener('click', askNotifications);
        return;
      }
      if (!('Notification' in window)) { notifStatus.textContent = 'This browser cannot show notifications: reminders appear inside the app.'; return; }
      const p = Notification.permission;
      notifStatus.innerHTML = p === 'granted' ? '✓ Notifications are allowed.'
        : p === 'denied' ? 'Notifications are blocked in your browser settings: reminders appear inside the app.'
        : '<button class="btn small" id="askNotif">Allow notifications</button>';
      root.querySelector('#askNotif')?.addEventListener('click', () => Notification.requestPermission().then(showNotifStatus));
    }
    showNotifStatus();
    root.querySelector('#remCheckin').onchange = ev => { updateSettings({ checkinReminder: ev.target.checked }); syncNativeReminders(); };
    root.querySelector('#remExam').onchange = ev => { updateSettings({ examReminder: ev.target.checked }); syncNativeReminders(); };
    root.querySelector('#remWind').onchange = ev => { updateSettings({ windDown: ev.target.checked }); syncNativeReminders(); };
    root.querySelector('#remCheckinTime').onchange = ev => { if (ev.target.value) { updateSettings({ reminderTime: ev.target.value }); syncNativeReminders(); } };
    root.querySelector('#remExamTime').onchange = ev => { if (ev.target.value) { updateSettings({ examReminderTime: ev.target.value }); syncNativeReminders(); } };
    root.querySelector('#stressAlert').onchange = (ev) => {
      updateSettings({ stressAlertEnabled: ev.target.checked });
      toast(ev.target.checked ? 'Support message on' : 'Support message off');
    };

    root.querySelector('#share').onclick = async () => {
      const text = JSON.stringify(anonymousSummary(allEntries(), getExperiments()), null, 2);
      const preview = root.querySelector('#sharePreview');
      preview.textContent = text;
      preview.hidden = false;
      try {
        if (window.AndroidApp) {
          window.AndroidApp.shareText('Balance Week – anonymous results', text);
        } else if (navigator.share) {
          await navigator.share({ title: 'Balance Week – anonymous results', text });
        } else {
          await navigator.clipboard.writeText(text);
          toast('Copied. Paste it in the Balance Week form or message.');
        }
      } catch (e) {
        if (e.name !== 'AbortError') toast('Could not share automatically: copy the text below.');
      }
    };

    root.querySelector('#export').onclick = () => {
      const csv = toCSV(root.querySelector('#withText').checked);
      if (window.AndroidApp) { window.AndroidApp.shareFile(`why-am-i-tired-${dateKey()}.csv`, 'text/csv', '﻿' + csv); return; }
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }); // BOM so Excel reads accents
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `why-am-i-tired-${dateKey()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };

    root.querySelector('#delete').onclick = () => {
      if (!confirm('Delete ALL your data from this phone? This cannot be undone.')) return;
      if (!confirm('Are you sure? Export your data first if you want to keep it.')) return;
      deleteAll();
      navigate('#/');
    };
  }

  draw();
}
