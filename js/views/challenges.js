// M7 #19 – Challenges: themed 7-day goals, checked automatically from the check-ins.

import { allEntries, getChallenges, activeChallenge, startChallenge, endChallenge } from '../store.js';
import { CHALLENGES, CHALLENGE_WIN, challengeProgress } from '../study.js';
import { esc, dateKey, fmtDate, toast } from '../util.js';

const ICON = { won: '✓', lost: '✕', missing: '·', today: '…', future: '' };

export function render(root) {
  function draw() {
    const today = dateKey(), entries = allEntries();
    let active = activeChallenge();
    let p = active && challengeProgress(active, entries, today);
    if (active && p.over) { endChallenge(active.id, p.completed ? 'done' : 'failed'); toast(p.completed ? 'Challenge completed! 🎉' : 'Challenge over.'); active = null; }
    const past = getChallenges().filter(c => c.status === 'done' || c.status === 'failed').reverse();
    const month = Number(today.slice(5, 7));

    root.innerHTML = `
      <h1>Challenges</h1>
      <p class="muted">7 days, one simple goal. Win at least ${CHALLENGE_WIN} days out of 7. Your check-ins are checked automatically.</p>
      ${active ? `
        <section class="card todo">
          <h2>${CHALLENGES[active.type].icon} ${CHALLENGES[active.type].title}</h2>
          <p>Goal each day: <b>${CHALLENGES[active.type].goal}</b></p>
          <div class="chal-days">${p.days.map(d => `<div class="chal-day ${d.state}">
            <small>${esc(fmtDate(d.date, { weekday: 'narrow' }))}</small><span>${ICON[d.state]}</span></div>`).join('')}</div>
          <p><b>${p.won}/${CHALLENGE_WIN}</b> days won${p.completed ? ' – challenge completed! 🎉' : ''}.</p>
          <button class="btn small ghost" id="stop">Give up</button>
        </section>` : ''}
      <h2 class="section-title">${active ? 'Other challenges' : 'Choose a challenge'}</h2>
      <ul class="exp-list card">${Object.entries(CHALLENGES).map(([type, c]) => `
        <li><div><b>${c.icon} ${c.title}</b> ${seasonal(c.season, month) ? '<span class="tag">Now</span>' : ''}<br>
          <span class="muted small"><span>${c.goal}</span> · <span>${c.season}</span></span></div>
          ${active ? '' : `<button class="btn small start" data-type="${type}">Start</button>`}</li>`).join('')}</ul>
      ${active ? '<p class="muted small">One challenge at a time.</p>' : ''}
      ${past.length ? `<h2 class="section-title">Past challenges</h2><ul class="exp-list card">${past.map(c => `
        <li><span>${CHALLENGES[c.type].icon} ${CHALLENGES[c.type].title}</span><span>${c.status === 'done' ? '🏅 Done' : 'Not this time'}</span></li>`).join('')}</ul>` : ''}`;

    root.querySelectorAll('.start').forEach(b => b.onclick = () => { startChallenge(b.dataset.type, today); toast('Challenge started. Good luck!'); draw(); });
    root.querySelector('#stop')?.addEventListener('click', () => { if (confirm('Give up this challenge?')) { endChallenge(active.id, 'stopped'); draw(); } });
  }
  draw();
}

function seasonal(season, month) {
  return (season === 'January' && month === 1) || (season === 'Winter' && [12, 1, 2].includes(month))
    || (season === 'Spring' && [3, 4, 5].includes(month)) || (season === 'Before exams' && [12, 1, 5, 6].includes(month));
}
