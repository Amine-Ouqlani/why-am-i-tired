// F17 – Reminders, best effort: a web app can only remind you while it is open
// (or kept in the background by the phone). Checked every 30 seconds.
// Uses a system notification when allowed, otherwise an in-app message.

import { hasConsent, getSettings, getEntry, getExams, shownReminderIds, markReminderShown, addStudyBlock } from './store.js';
import { dueReminders, studyTimerState } from './schedule.js';
import { timer, setLastPhase, setPendingFocus } from './timer.js';
import { dateKey, toMinutes, toast, hhmm } from './util.js';
import { tr } from './i18n.js';

const TARGET = { checkin: '#/checkin', exam: '#/tools', winddown: '#/breathe', timer: '#/tools' };

export async function notify(id, title, body) {
  title = tr(title); body = tr(body);
  const url = TARGET[id] || '#/home';
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) { await reg.showNotification(title, { body, tag: id, icon: 'icons/icon-192.png', data: { url } }); return; }
      new Notification(title, { body, tag: id, icon: 'icons/icon-192.png' });
      return;
    } catch { /* fall back to the in-app message */ }
  }
  toast(`${title} – ${body}`, 6000);
}

function now() {
  const d = new Date();
  return { today: dateKey(d), nowMin: toMinutes(`${d.getHours()}:${d.getMinutes()}`) };
}

export function checkReminders() {
  if (!hasConsent()) return;
  const { today, nowMin } = now();
  const due = dueReminders({
    nowMin, today,
    settings: getSettings(),
    checkinDone: getEntry(today).checkinDone,
    exams: getExams(),
    shownIds: shownReminderIds(today),
  });
  for (const r of due) { markReminderShown(today, r.id); notify(r.id, r.title, r.body); }
}

export function checkTimer() {
  if (!timer.running) return;
  const st = studyTimerState(timer.startMs, Date.now(), timer.work, timer.brk);
  if (st.phase !== timer.lastPhase) {
    setLastPhase(st.phase);
    if (st.phase === 'break') {
      // A full work block is over: save it (M7 #13) and ask for a focus rating (#14).
      const startAt = new Date(Date.now() - timer.work * 60000);
      const b = addStudyBlock({ date: dateKey(startAt), start: hhmm(startAt), minutes: timer.work });
      setPendingFocus(b.id);
      notify('timer', 'Break time!', `${timer.brk} minutes: stand up, drink water, rest your eyes.`);
    }
    else notify('timer', 'Back to work', `Block ${st.round}: ${timer.work} minutes of focus.`);
  }
}

export function startReminders() {
  checkReminders();
  setInterval(checkReminders, 30000);
  setInterval(checkTimer, 5000);
}
