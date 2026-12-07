// M7 #13 revision hours vs sleep and stress, #14 focus score.

import { allEntries, getStudyBlocks } from '../store.js';
import { studyWeeks, focusStats } from '../study.js';
import { weekStart } from '../insights.js';
import { esc, dateKey, fmtDate } from '../util.js';

export function render(root) {
  const entries = allEntries(), blocks = getStudyBlocks();
  const weeks = studyWeeks(blocks, entries, weekStart(dateKey()));
  const f = focusStats(blocks, entries);
  const maxH = Math.max(1, ...weeks.map(w => w.hours));

  root.innerHTML = `
    <h1>My study</h1>
    <section class="card">
      <h2>Study hours per week</h2>
      ${blocks.length ? `
        <div class="score-weeks">${weeks.map(w => `
          <div><span class="col" style="height:${Math.round(w.hours / maxH * 65)}%"></span>
          <small><b>${w.hours} h</b></small><small class="muted">${esc(fmtDate(w.from, { day: 'numeric', month: 'short' }))}</small></div>`).join('')}
        </div>
        <table class="compare"><thead><tr><th>Week of</th><th>Study</th><th>Sleep</th><th>Stress</th></tr></thead><tbody>
          ${weeks.filter(w => w.hours || w.sleep != null).map(w => `<tr><td>${esc(fmtDate(w.from, { day: 'numeric', month: 'short' }))}</td>
            <td>${w.hours} h</td><td>${w.sleep ?? '–'}${w.sleep != null ? ' h' : ''}</td><td>${w.stress ?? '–'}${w.stress != null ? '/5' : ''}</td></tr>`).join('')}
        </tbody></table>
        <p class="muted small">Look for weeks where study hours go up and sleep goes down: does it really pay off?</p>`
      : '<p class="muted">Use the study-break timer in Tools: every finished block is counted here.</p>'}
    </section>

    <section class="card">
      <h2>🎯 Focus</h2>
      ${f.rated ? `
        <p>Average focus: <b>${f.average}/5</b> over ${f.rated} rated block${f.rated > 1 ? 's' : ''}.</p>
        <table class="compare"><tbody>${f.parts.map(p => `<tr><td>${p.label}</td><td>${p.avg ?? '–'}${p.avg != null ? '/5' : ''}</td>
          <td class="muted small">${p.count} block${p.count === 1 ? '' : 's'}</td></tr>`).join('')}</tbody></table>
        <p>${f.best ? `You focus best in the <b>${f.best.label.toLowerCase()}</b>.` : 'Rate at least 3 blocks in two parts of the day to find your best time.'}</p>
        ${f.sleepEffect ? `<p>After a short night (under 6h30) your focus is <b>${f.sleepEffect.short}/5</b>,
          after a normal night <b>${f.sleepEffect.normal}/5</b>.</p>` : ''}`
      : '<p class="muted">After each block of the study timer, rate your focus in one tap.</p>'}
    </section>
    <a class="btn ghost" href="#/tools">Back to tools</a>`;
}
