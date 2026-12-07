// M7 #4 – Monthly report, printable / savable as PDF.

import { allEntries, getStudyBlocks, getSettings } from '../store.js';
import { monthReport } from '../study.js';
import { esc, dateKey, fmtDate, parseKey } from '../util.js';
import { locale } from '../i18n.js';

const shift = (month, n) => { const d = parseKey(month + '-01'); d.setMonth(d.getMonth() + n); return dateKey(d).slice(0, 7); };
const monthName = m => parseKey(m + '-01').toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
const short = d => esc(fmtDate(d, { weekday: 'short', day: 'numeric' }));

export function render(root, params) {
  const thisMonth = dateKey().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(params.month || '') ? params.month : thisMonth;
  const r = monthReport(allEntries(), getStudyBlocks(), month);
  const name = getSettings().firstName;

  root.innerHTML = `
    <div class="row no-print">
      <a class="btn small ghost" href="#/report?month=${shift(month, -1)}">‹ ${esc(monthName(shift(month, -1)))}</a>
      ${month < thisMonth ? `<a class="btn small ghost" href="#/report?month=${shift(month, 1)}">${esc(monthName(shift(month, 1)))} ›</a>` : ''}
    </div>
    <h1>${esc(monthName(month))}</h1>
    <p class="muted">Monthly report${name ? ' · ' + esc(name) : ''} · Why am I tired?</p>
    ${!r.enough ? `<p class="card soft">This report needs at least 5 check-ins in the month (now ${r.days}).</p>` : `
      <section class="card">
        <h2>Overview · ${r.days} check-ins</h2>
        <table class="compare"><tbody>
          <tr><td>Average sleep</td><td><b>${r.sleep ?? '–'}${r.sleep != null ? ' h' : ''}</b></td></tr>
          <tr><td>Sleep quality</td><td><b>${r.sleepQuality}/5</b></td></tr>
          <tr><td>Mood</td><td><b>${r.mood}/5</b></td></tr>
          <tr><td>Stress</td><td><b>${r.stress}/5</b></td></tr>
          <tr><td>Active days</td><td><b>${r.activeDays}</b>${r.sportMinutes ? ` · ${r.sportMinutes} min of sport` : ''}</td></tr>
          <tr><td>Study (timer)</td><td><b>${r.studyHours} h</b></td></tr>
          <tr><td>Good things written</td><td><b>${r.goodThings}</b></td></tr>
        </tbody></table>
      </section>

      <section class="card">
        <h2>What your good days had in common</h2>
        ${r.factors.length ? `<ul class="factor-list">${r.factors.map(f => `
            <li>On your best days you <b>${f.label}</b> <span class="muted">(${f.good}% of good days vs ${f.bad}% of hard days)</span></li>`).join('')}</ul>`
          : '<p class="muted">No clear difference between your good and hard days this month.</p>'}
        <p class="small">Best days: ${r.bestDays.map(short).join(', ')} · Hardest days: ${r.worstDays.map(short).join(', ')}</p>
        <p class="muted small">Good and hard days are ranked by mood, stress and sleep quality. A link is not a proof: test it with an experiment.</p>
      </section>

      <section class="card">
        <h2>Week by week</h2>
        <table class="compare"><thead><tr><th>Week of</th><th>Days</th><th>Sleep</th><th>Mood</th><th>Stress</th></tr></thead><tbody>
          ${r.weeks.map(w => `<tr><td>${esc(fmtDate(w.from, { day: 'numeric', month: 'short' }))}</td><td>${w.days}</td>
            <td>${w.sleep ?? '–'}${w.sleep != null ? ' h' : ''}</td><td>${w.mood}</td><td>${w.stress}</td></tr>`).join('')}
        </tbody></table>
      </section>
      <p class="muted small">Personal data, not a medical document. You can show it to a doctor or the student health service if you want.</p>
      <button class="btn primary wide no-print" id="print">Save as PDF / Print</button>`}
    <a class="btn ghost no-print" href="#/insights">Back</a>`;

  root.querySelector('#print')?.addEventListener('click', () =>
    window.AndroidApp ? window.AndroidApp.print(document.title) : window.print()); // the app uses Android's print screen
}
