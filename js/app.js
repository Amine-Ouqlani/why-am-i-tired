// Entry point: a tiny hash router (#/home, #/checkin?date=..., ...).
// Each screen lives in js/views/ and exports render(root, params).
// render() may return a cleanup function (e.g. to stop a timer when leaving the screen).

import { hasConsent, getSettings } from './store.js';
import { startTranslation } from './i18n.js';
import { applyDisplay } from './display.js';
import * as onboarding from './views/onboarding.js';
import * as home from './views/home.js';
import * as checkin from './views/checkin.js';
import * as history from './views/history.js';
import * as breathe from './views/breathe.js';
import * as help from './views/help.js';
import * as settings from './views/settings.js';
import * as lock from './views/lock.js';
import * as insights from './views/insights.js';
import * as tools from './views/tools.js';
import * as goodthings from './views/goodthings.js';
import * as why from './views/why.js';
import * as journal from './views/journal.js';
import * as progress from './views/progress.js';
import * as planner from './views/planner.js';
import * as study from './views/study.js';
import * as report from './views/report.js';
import * as challenges from './views/challenges.js';
import * as wrapped from './views/wrapped.js';
import * as talk from './views/talk.js';
import * as alarm from './views/alarm.js';
import { saveFinishedNight } from './views/alarm.js';
import { startReminders } from './reminders.js';

const ROUTES = { home, checkin, insights, history, breathe, help, settings, tools, goodthings, why, journal, progress,
  planner, study, report, challenges, wrapped, talk, alarm };

let cleanup = null;

function parseHash() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { name: path || 'home', params: Object.fromEntries(new URLSearchParams(query)) };
}

function isLocked() {
  return Boolean(getSettings().pinHash) && sessionStorage.getItem('unlocked') !== '1';
}

function showChrome(visible) {
  document.getElementById('topbar').hidden = !visible;
  document.getElementById('bottomnav').hidden = !visible;
}

function router() {
  if (cleanup) { cleanup(); cleanup = null; }
  const root = document.getElementById('view');
  let { name, params } = parseHash();

  // Gatekeepers: consent first (F1), then the optional PIN (F16).
  // The help page stays reachable even when locked.
  if (!hasConsent()) {
    showChrome(false);
    cleanup = onboarding.render(root, params) || null;
    return;
  }
  if (isLocked() && name !== 'help') {
    showChrome(false);
    cleanup = lock.render(root, params) || null;
    return;
  }

  const view = ROUTES[name] || home;
  if (!ROUTES[name]) name = 'home';
  showChrome(true);
  document.querySelectorAll('#bottomnav a').forEach(a => {
    a.classList.toggle('active', a.dataset.route === name);
    if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  root.focus({ preventScroll: true }); // screen readers start reading the new screen
  root.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
  cleanup = view.render(root, params) || null;
}

applyDisplay();
startTranslation();
window.addEventListener('hashchange', router);
// Android app: a night finished by the smart alarm is saved as sleep when the app opens or comes back.
const appResume = () => { if (hasConsent() && saveFinishedNight()) router(); };
window.onAndroidResume = appResume;
if (window.AndroidAlarm && hasConsent()) saveFinishedNight();
router();
startReminders();

// Offline support (PWA). Not available when opened as a file:// page.
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.AndroidAlarm) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker not registered', err));
}
// Ask the browser not to clear our data when the phone is low on storage.
navigator.storage?.persist?.();
