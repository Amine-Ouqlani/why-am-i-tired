// F15 – "Need help?" page. Contacts come from config.js.
// Reachable from every screen, even when the app is locked by a PIN.

import { HELP_CONTACTS } from '../config.js';
import { esc } from '../util.js';

export function render(root) {
  root.innerHTML = `
    <h1>Need help?</h1>
    <p>If you feel overwhelmed, you don't have to deal with it alone. Talking to someone helps.</p>
    <p class="card warn"><b>If you or someone else is in immediate danger, call 15 or 112 now.</b></p>
    <a class="btn primary wide" href="#/talk">Not sure who to talk to? Find the right person</a>
    ${HELP_CONTACTS.map(c => `
      <section class="card contact">
        <h2>${esc(c.name)}</h2>
        <p class="muted">${esc(c.detail)}</p>
        ${c.phone ? `<a class="btn primary" href="tel:${esc(c.phone)}">Call ${esc(c.phone)}</a>` : ''}
      </section>`).join('')}
    <p class="muted small">This app is a well-being tool, not a medical service.</p>
    <a class="btn ghost" href="#/home">Back</a>`;
}
