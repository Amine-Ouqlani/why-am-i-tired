// Small HTML pieces shared by several screens (Home and Insights).

import { EXPERIMENTS } from '../insights.js';
import { esc, fmtDate } from '../util.js';

// F8 – comparison card for a finished experiment.
export function comparisonCard(exp, cmp) {
  const title = EXPERIMENTS[exp.type]?.title ?? exp.type;
  const period = `${fmtDate(exp.startDate, { day: 'numeric', month: 'short' })} – ${fmtDate(exp.endDate, { day: 'numeric', month: 'short' })}`;
  if (!cmp.enough) {
    return `
      <section class="card">
        <h2>${esc(title)}</h2>
        <p class="muted small">${period}</p>
        <p>Not enough data to compare: ${cmp.daysBefore} check-in(s) the week before, ${cmp.daysDuring} during the experiment
        (at least 4 needed in each week).</p>
      </section>`;
  }
  const row = m => {
    if (m.before == null) return '';
    const cls = m.improved > 0 ? 'up' : m.improved < 0 ? 'down' : 'same';
    const word = m.improved > 0 ? 'better' : m.improved < 0 ? 'worse' : 'same';
    return `<tr><td>${m.label}</td><td>${m.before}${m.unit}</td><td><b>${m.during}${m.unit}</b></td>
            <td class="trend ${cls}">${word}</td></tr>`;
  };
  return `
    <section class="card">
      <h2>${esc(title)}</h2>
      <p class="muted small">${period} · ${cmp.daysDuring} days logged
        ${cmp.adherence != null ? ` · you followed it ${cmp.adherence} % of the time` : ''}</p>
      <table class="compare">
        <thead><tr><th></th><th>Week before</th><th>Experiment</th><th></th></tr></thead>
        <tbody>${cmp.metrics.map(row).join('')}</tbody>
      </table>
      <p class="muted small">This is a pattern in your own data, not proof. Other things also changed this week (exams, weather…).</p>
    </section>`;
}

// F13 – weekly summary.
export function summaryCard(s, { dismissible = false } = {}) {
  const v = (x, unit) => (x == null ? '–' : x + unit);
  return `
    <section class="card soft">
      <h2>Your week · ${fmtDate(s.start, { day: 'numeric', month: 'short' })} – ${fmtDate(s.end, { day: 'numeric', month: 'short' })}</h2>
      <ul class="summary">
        <li><span>Check-ins</span><b>${s.checkins}/7</b></li>
        <li><span>Sleep</span><b>${v(s.sleepHours, ' h')} · quality ${v(s.sleepQuality, '/5')}</b></li>
        <li><span>Mood</span><b>${v(s.mood, '/5')}</b></li>
        <li><span>Stress</span><b>${v(s.stress, '/5')}</b></li>
        <li><span>Days with friends</span><b>${s.socialDays}</b></li>
        <li><span>Best day</span><b>${esc(fmtDate(s.bestDay, { weekday: 'long' }))}</b></li>
      </ul>
      ${s.goodThing ? `<p>One good thing this week: “<span translate="no">${esc(s.goodThing)}</span>”</p>` : ''}
      ${dismissible ? '<button class="btn small ghost" id="dismissSummary">Close</button>' : ''}
    </section>`;
}

// F10 – high-stress message. Wording to be reviewed by the student health service.
export function stressAlertCard() {
  return `
    <section class="card warn" id="stressAlert">
      <h2>Your stress has been high for several days</h2>
      <p>That's common, especially around exams. But you don't have to handle it alone.</p>
      <p><b>A tip:</b> take a real break today. A walk, a meal with someone, or a few minutes of slow breathing.</p>
      <div class="row">
        <a class="btn primary small" href="#/breathe">Breathe now</a>
        <a class="btn small" href="#/talk">Talk to someone</a>
        <button class="btn small ghost" id="closeAlert">Close</button>
      </div>
    </section>`;
}
