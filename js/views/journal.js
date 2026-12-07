// #11 – Private journal: the notes written in the check-in, with a mood calendar.

import { allEntries } from '../store.js';
import { esc, dateKey, addDays, fmtDate } from '../util.js';

const MOOD_FACE = ['', '😞', '😕', '😐', '🙂', '😄'];

export function render(root) {
  const today = dateKey();
  const entries = allEntries();
  const map = Object.fromEntries(entries.map(e => [e.date, e]));
  const notes = entries.filter(e => e.note).reverse();
  const days = Array.from({ length: 35 }, (_, i) => addDays(today, i - 34));

  root.innerHTML = `
    <h1>Journal</h1>
    <section class="card">
      <h2>Mood – last 5 weeks</h2>
      <div class="calendar mood-cal">
        ${days.map(d => { const m = map[d]?.checkinDone ? map[d].mood : null;
          return `<span class="cal ${m ? 'm' + m : ''} ${d === today ? 'today' : ''}" role="img" aria-label="${esc(fmtDate(d))}${m ? ' · mood ' + m + '/5' : ''}" title="${esc(fmtDate(d))}${m ? ' · mood ' + m + '/5' : ''}">${Number(d.slice(8))}</span>`; }).join('')}
      </div>
      <div class="legend">${[1, 2, 3, 4, 5].map(m => `<span><i class="cal m${m}"></i>${MOOD_FACE[m]}</span>`).join('')}</div>
    </section>
    <h2 class="section-title">My notes</h2>
    ${notes.length
      ? `<ul class="good-list">${notes.map(e => `
          <li><span class="muted small">${esc(fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))}
              ${e.mood ? ' · ' + MOOD_FACE[e.mood] : ''}</span>
              <p class="note" translate="no">${esc(e.note)}</p></li>`).join('')}</ul>`
      : '<p class="card soft">No notes yet. The check-in has an optional "Journal" box at the end.</p>'}
    <p class="muted small">🔒 Your notes stay on this phone. They are never shared, even in the anonymous results.
    Set a PIN in Settings to lock the app.</p>`;
}
