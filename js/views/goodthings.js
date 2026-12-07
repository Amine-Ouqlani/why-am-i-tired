// F11 – "My good things": every "one good thing" written in the check-in, newest first.

import { allEntries } from '../store.js';
import { esc, fmtDate } from '../util.js';

export function render(root) {
  const items = allEntries().filter(e => e.goodThing).reverse();
  root.innerHTML = `
    <h1>My good things</h1>
    <p class="muted">Small good moments you wrote down. Come back here on harder days.</p>
    ${items.length
      ? `<ul class="good-list">${items.map(e => `
          <li><span class="muted small">${esc(fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>
              <p>“<span translate="no">${esc(e.goodThing)}</span>”</p></li>`).join('')}</ul>`
      : '<p class="card soft">Nothing yet. Each evening, the check-in lets you write one good thing about your day.</p>'}
    <a class="btn ghost" href="#/tools">Back to tools</a>`;
}
