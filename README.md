# Why am I tired?

A small web app (PWA) for the **Balance Week** civic engagement project: a 30-second daily check-in
that helps students understand what affects their sleep, mood and stress.

The full specification is in `Cahier_des_charges_Why_am_I_tired.pdf` (feature numbers F1–F17 below refer to it).

## Status: milestone M7 (F1–F17 + personal insights + study life)

| Feature | Status |
|---|---|
| F1 Onboarding and consent | done |
| F2 Daily check-in (incl. social contact, one good thing, quick water/coffee buttons) | done |
| F3 Sleep log (Good night / Good morning buttons + manual times) | done |
| F4 Home and history (7/30-day charts, 30-day calendar) | done |
| F5 Observation phase (14 check-ins) | done |
| F6 Suggestions, rules R1–R7 with evidence | done |
| F7 Weekly experiments + "did you follow it?" in the check-in | done |
| F8 Comparison card (experiment week vs week before) | done |
| F10 High-stress alert (5 check-ins at 4–5, max once a week, can be turned off) | done – wording to be reviewed by the health service |
| F13 Weekly summary (home + Insights) | done |
| F14 Breathing exercise | done (opened from Home and Tools) |
| F15 Need help? page | done (student health service contact still to fill in `js/config.js`) |
| F16 Data: local storage, CSV export, delete all, optional PIN, anonymous results | done |
| F9 Exam mode: exam dates, "exam tomorrow" card, study-break timer, exam periods vs normal days | done |
| F11 "My good things" page + a past good thing shown on low-mood days | done |
| F12 Bedtime calculator (90-min cycles) + optional wind-down reminder | done |
| F17 Reminders (check-in, evening before an exam, wind-down; max 3 a day) | done – best effort: only while the app is open or in the background |
| M6 "Why am I tired?" – likely reasons from the last 3 days, from day 1 | done |
| M6 Check-in: phone in bed, naps, sport (type + minutes), private journal note | done |
| M6 New rules R8 (phone in bed) and R9 (long naps) + 2 new experiments | done |
| M6 Energy taps (Home) and energy curve (Insights) | done |
| M6 Balance score /100 (Home + Progress), streaks, 10 badges, sport summary | done |
| M6 Journal page with a 5-week mood calendar | done |
| M7 Planner (deadlines, classes, events + exams) with a "heavy week" warning on Home | done |
| M7 Study blocks saved by the timer, focus rating after each block, study hours vs sleep and stress | done |
| M7 Monthly report (what your good days had in common), printable / save as PDF | done |
| M7 Challenges: 6 themed 7-day goals, checked automatically (win 5 days out of 7) | done |
| M7 "Wrapped" semester recap (story slides + shareable image with totals only) | done |
| M8 French version (language chosen at first launch or in Settings) | done |
| M8 "Talk to someone": a few questions point to the right person to contact | done |
| M8 Accessibility: larger text, high contrast, less motion, skip link, screen-reader labels | done |
| Android app (`android/`): the web app + a native smart alarm (motion sensor, Google Sleep API, system alarm), native reminders, share, export, print | done – tested on a Galaxy A56 |
| M9 Group mode, tips wall, buddy, push notifications (Supabase) | next |

## Tests

```
node tests/run-tests.js
```

72 unit tests check the rule engine and calculations (sleep across midnight, thresholds, minimum days,
caffeine compared with the *next* night, comparison card, stress alert, weekly summary, anonymity of shared results, bedtime calculator, exam periods, study timer, which reminders are due).

## Run it on your computer

From this folder:

```
python -m http.server 8767
```

Then open http://localhost:8767 in a browser. (Opening `index.html` directly as a file does not work:
the browser blocks JavaScript modules on `file://`.)

To test on a phone: put the folder online (e.g. GitHub Pages, which uses https), open the address on the phone,
then use the browser's "Add to home screen".

## How the code is organised

```
index.html            page shell: top bar, <main id="view">, bottom navigation
css/style.css         all styles (light + dark theme)
js/app.js             router: reads the address (#/home, #/checkin...) and shows the right screen
js/store.js           ALL data reading/writing (localStorage), CSV export, delete
js/util.js            dates, times, sleep duration, HTML escaping, toast messages
js/config.js          values to change easily: help contacts, 14-day observation, 3 editable days
js/pin.js             PIN hashing (SHA-256)
js/schedule.js        bedtime calculator, exams, study timer, which reminders are due (pure functions)
js/timer.js           study-timer state (kept while you change screen)
js/reminders.js       checks reminders every 30 s, shows a notification or an in-app message
js/wellbeing.js       diagnosis, energy curve, Balance score, streaks and badges (pure functions)
js/study.js           planner load, study and focus stats, monthly report, challenges, Wrapped (pure functions)
js/i18n.js           translation engine: English text in the code, French from js/lang/fr.js
js/lang/fr.js        French dictionary
js/display.js        text size, high contrast, less motion
js/insights.js        the "intelligence": rules R1–R7, comparisons, stress alert, weekly summary (pure functions, tested)
js/views/*.js         one file per screen; each exports render(root, params)
js/views/cards.js     shared pieces: comparison card, weekly summary, stress message
tests/run-tests.js    unit tests (Node.js)
sw.js                 service worker (offline use)
manifest.webmanifest  app name and icons for "Add to home screen"
```

No framework, no build step, no external library: everything can be read and explained.

## Data and privacy

- Everything is stored in the browser's `localStorage` on the phone, under the key `whyamitired.v1`.
- Nothing is sent anywhere. No account, no analytics.
- The PIN is a privacy screen (stored as a hash), not encryption of the data.
- Clearing the browser's data for the site deletes everything.

## Before the campaign

- Fill in the student health service contact in `js/config.js` (open question Q4).
- Have the texts of the app reviewed by the health-service partner.
- Increase `VERSION` in `sw.js` whenever files are added or renamed.
