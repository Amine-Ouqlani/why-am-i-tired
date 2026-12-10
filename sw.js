// Service worker: makes the app work offline.
// Strategy "network first, cache as fallback": always try to get the latest files,
// and use the saved copy when there is no connection.
// Increase VERSION when the list of files changes.

const VERSION = 'wait-v12';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/store.js', 'js/util.js', 'js/config.js', 'js/pin.js', 'js/insights.js', 'js/schedule.js', 'js/timer.js', 'js/reminders.js', 'js/wellbeing.js', 'js/study.js', 'js/i18n.js', 'js/lang/fr.js', 'js/display.js',
  'js/views/onboarding.js', 'js/views/home.js', 'js/views/checkin.js', 'js/views/history.js',
  'js/views/breathe.js', 'js/views/help.js', 'js/views/settings.js', 'js/views/lock.js',
  'js/views/insights.js', 'js/views/cards.js', 'js/views/tools.js', 'js/views/goodthings.js',
  'js/views/why.js', 'js/views/journal.js', 'js/views/progress.js',
  'js/views/planner.js', 'js/views/study.js', 'js/views/report.js', 'js/views/challenges.js', 'js/views/wrapped.js', 'js/views/talk.js', 'js/views/alarm.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }) // always revalidate, so updates show up right away
      .then(response => {
        const copy = response.clone();
        caches.open(VERSION).then(cache => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});

// F17: tapping a reminder opens (or focuses) the app on the right screen.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '#/home', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const client = list[0];
    if (client) { client.navigate?.(url); return client.focus(); }
    return self.clients.openWindow(url);
  }));
});
