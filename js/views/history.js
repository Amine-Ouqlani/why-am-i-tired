// F4 – History: 7- and 30-day charts + calendar of check-ins.
// Charts are drawn as simple SVG (no library). Days without data are gaps, never zeros.

import { getEntry, getExams } from '../store.js';
import { esc, dateKey, addDays, daysBetween, fmtDate, sleepMinutes, fmtDuration } from '../util.js';
import { EDITABLE_DAYS } from '../config.js';

const CHARTS = [
  { title: 'Sleep duration (hours)', min: 0, max: 12, get: e => { const m = sleepMinutes(e.bedtime, e.wakeTime); return m == null ? null : m / 60; } },
  { title: 'Sleep quality (1–5)', min: 1, max: 5, get: e => e.sleepQuality },
  { title: 'Mood (1–5)', min: 1, max: 5, get: e => e.mood },
  { title: 'Stress (1–5)', min: 1, max: 5, get: e => e.stress },
];

function chartSVG(values, min, max, labels) {
  const W = 320, H = 120, P = 22;
  const n = values.length;
  const x = i => P + (n === 1 ? 0 : i * (W - 2 * P) / (n - 1));
  const y = v => H - P - (v - min) * (H - 2 * P) / (max - min);

  // Split the line where data is missing.
  const segments = [];
  let current = [];
  values.forEach((v, i) => {
    if (v == null) { if (current.length) segments.push(current); current = []; }
    else current.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (current.length) segments.push(current);

  const grid = [min, (min + max) / 2, max].map(v =>
    `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" class="grid"/>
     <text x="2" y="${y(v) + 4}" class="axis">${Number.isInteger(v) ? v : v.toFixed(0)}</text>`).join('');
  const lines = segments.map(s => `<polyline points="${s.join(' ')}" class="line"/>`).join('');
  const dots = values.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="3" class="dot"/>`).join('');

  const known = values.filter(v => v != null);
  const summary = known.length
    ? `${known.length} values from ${labels[0]} to ${labels[1]}. Lowest ${Math.min(...known).toFixed(1)}, highest ${Math.max(...known).toFixed(1)}, latest ${known[known.length - 1].toFixed(1)}.`
    : 'No data';
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${summary}">
    ${grid}${lines}${dots}
    <text x="${P}" y="${H - 4}" class="axis">${labels[0]}</text>
    <text x="${W - P}" y="${H - 4}" class="axis" text-anchor="end">${labels[1]}</text>
  </svg>`;
}

export function render(root, params) {
  const range = params.range === '30' ? 30 : 7;
  const today = dateKey();
  const days = Array.from({ length: range }, (_, i) => addDays(today, i - range + 1));
  const entries = days.map(getEntry);
  const hasData = entries.some(e => e.checkinDone || e.bedtime);
  const labels = [fmtDate(days[0], { day: 'numeric', month: 'short' }), 'today'];

  // Calendar always shows the last 30 days.
  const examDates = new Set(getExams().map(x => x.date));
  const calDays = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));

  root.innerHTML = `
    <h1>History</h1>
    <div class="seg tabs">
      <a href="#/history?range=7" class="${range === 7 ? 'sel' : ''}">7 days</a>
      <a href="#/history?range=30" class="${range === 30 ? 'sel' : ''}">30 days</a>
    </div>

    ${hasData ? '' : '<p class="card soft">No data yet for this period. Do your first check-in to see your charts.</p>'}

    ${CHARTS.map(c => `
      <section class="card">
        <h2>${c.title}</h2>
        ${chartSVG(entries.map(c.get), c.min, c.max, labels)}
      </section>`).join('')}

    <section class="card">
      <h2>Last 30 days</h2>
      <div class="calendar">
        ${calDays.map(d => {
          const e = getEntry(d);
          return `<button class="cal ${e.checkinDone ? 'on' : ''} ${d === today ? 'today' : ''} ${examDates.has(d) ? 'exam' : ''}" data-date="${d}"
                   aria-label="${fmtDate(d)}${e.checkinDone ? ', check-in done' : ''}${examDates.has(d) ? ', exam' : ''}">${Number(d.slice(8))}</button>`;
        }).join('')}
      </div>
      <p class="muted small">Filled = check-in done. Dot = exam day. Tap a day to see it.</p>
      <div id="dayDetail"></div>
    </section>`;

  root.querySelector('.calendar').addEventListener('click', (ev) => {
    const btn = ev.target.closest('.cal');
    if (!btn) return;
    const d = btn.dataset.date;
    const e = getEntry(d);
    const editable = daysBetween(d, today) <= EDITABLE_DAYS;
    const yn = v => v == null ? '–' : v ? 'yes' : 'no';
    root.querySelector('#dayDetail').innerHTML = `
      <div class="detail">
        <h3>${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>
        ${e.checkinDone || e.bedtime ? `
          <ul>
            <li>Sleep: ${fmtDuration(sleepMinutes(e.bedtime, e.wakeTime))}${e.bedtime ? ` (${e.bedtime} → ${e.wakeTime})` : ''} · quality ${e.sleepQuality ?? '–'}/5</li>
            <li>Mood ${e.mood ?? '–'}/5 · Stress ${e.stress ?? '–'}/5</li>
            <li>Caffeine: ${e.lastCaffeine ? 'last at ' + e.lastCaffeine : 'none'} · Water: ${e.water} glasses</li>
            <li>Regular meals: ${yn(e.regularMeals)} · Active: ${yn(e.active)} · Time with someone: ${yn(e.social)}</li>
            ${e.goodThing ? `<li>Good thing: “<span translate="no">${esc(e.goodThing)}</span>”</li>` : ''}
          </ul>` : '<p class="muted">No check-in this day.</p>'}
        ${editable ? `<a class="btn small" href="#/checkin?date=${d}">${e.checkinDone ? 'Edit' : 'Fill in'} this day</a>` : ''}
      </div>`;
  });
}
