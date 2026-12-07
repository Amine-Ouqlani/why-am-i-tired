// Insights screen: F5 observation counter, F6 suggestions, F7 experiments, F8 comparison cards, F13 summary.

import { allEntries, getExams, getExperiments, activeExperiment, startExperiment, stopExperiment } from '../store.js';
import {
  getSuggestions, compareExperiment, weeklySummary, summaryWeekFor, byDate, EXPERIMENTS, MIN_DAYS_TOTAL, examComparison,
} from '../insights.js';
import { dateKey, daysBetween, toast } from '../util.js';
import { comparisonCard, summaryCard } from './cards.js';
import { examPeriodDays } from '../schedule.js';
import { energyCurve } from '../wellbeing.js';

export function render(root) {
  function draw() {
    const today = dateKey();
    const entries = allEntries();
    const map = byDate(entries);
    const active = activeExperiment(today);
    const sug = getSuggestions(entries, today);
    const finished = getExperiments().filter(x => x.status === 'finished').reverse();
    const summary = weeklySummary(map, summaryWeekFor(today, new Date().getHours()));

    const activeHTML = active ? `
      <section class="card todo">
        <h2>Current experiment: ${EXPERIMENTS[active.type].title}</h2>
        <p>${EXPERIMENTS[active.type].how}</p>
        <p class="muted">Day ${daysBetween(active.startDate, today) + 1} of 7. Each evening, the check-in asks if you followed it.</p>
        <div class="progress"><span style="width:${Math.round(100 * (daysBetween(active.startDate, today) + 1) / 7)}%"></span></div>
        <p class="muted small">ⓘ One experiment at a time: if you changed two habits together, you couldn't know which one made the difference.
        The next one can start when this one ends.</p>
        <button class="btn small ghost" id="stopExp" data-id="${active.id}">Stop this experiment</button>
      </section>` : '';

    let suggestionsHTML;
    if (!sug.unlocked) {
      suggestionsHTML = `
        <section class="card soft">
          <h2>Observation phase</h2>
          <p>The app needs <b>${MIN_DAYS_TOTAL}</b> check-ins before it can spot patterns in your data.
          <b>${sug.left}</b> to go.</p>
          <div class="progress"><span style="width:${Math.round(100 * sug.done / MIN_DAYS_TOTAL)}%"></span></div>
        </section>`;
    } else if (!sug.suggestions.length) {
      suggestionsHTML = `
        <section class="card soft">
          <h2>No clear pattern yet</h2>
          <p>Your data doesn't show a strong link right now. Keep logging, or choose an experiment below.</p>
        </section>`;
    } else {
      suggestionsHTML = `
        <h2 class="section-title">What we noticed</h2>
        ${sug.suggestions.map(s => `
          <section class="card">
            <p class="evidence">${s.evidence}</p>
            <p>Possible link. Want to test it? <b>${EXPERIMENTS[s.experiment].title}</b> for 7 days.</p>
            ${active
              ? '<p class="muted small">You can test this after your current experiment ends (one at a time).</p>'
              : `<button class="btn primary small start" data-type="${s.experiment}" data-source="${s.rule}">Test it for 7 days</button>`}
          </section>`).join('')}`;
    }

    const chooserHTML = active ? '' : `
      <h2 class="section-title">Or choose your own experiment</h2>
      <section class="card">
        <p class="muted small">ⓘ One at a time, for 7 days, so you know exactly what made the difference.</p>
        <ul class="exp-list">
          ${Object.entries(EXPERIMENTS).map(([type, x]) => `
            <li><div><b>${x.title}</b><br><span class="muted small">${x.how}</span></div>
                <button class="btn small start" data-type="${type}" data-source="manual">Start</button></li>`).join('')}
        </ul>
      </section>`;

    // F9: exam weeks vs normal weeks, once at least one exam is in the past.
    const pastExams = getExams().filter(x => x.date <= today);
    let examHTML = '';
    if (pastExams.length) {
      const c = examComparison(allEntries(), examPeriodDays(pastExams));
      examHTML = `<section class="card">
        <h2>📅 Exam periods vs normal days</h2>
        ${c.enough ? `<table class="compare"><thead><tr><th></th><th>Exam periods</th><th>Normal days</th></tr></thead><tbody>
            ${c.rows.map(r => `<tr><td>${r.label}</td><td>${r.exam ?? '–'}${r.exam != null ? r.unit : ''}</td><td>${r.normal ?? '–'}${r.normal != null ? r.unit : ''}</td></tr>`).join('')}
          </tbody></table>
          <p class="muted small">Exam period = exam day and the 3 days before. Based on ${c.examDays} exam-period days and ${c.normalDays} normal days.</p>`
        : `<p class="muted">Not enough data yet: at least 5 check-ins in exam periods and 5 on normal days are needed
            (now ${c.examDays} and ${c.normalDays}).</p>`}
      </section>`;
    }

    // #8: energy curve (needs 3 taps in at least 2 parts of the day).
    const curve = energyCurve(entries);
    const energyHTML = curve.total ? `<section class="card">
        <h2>⚡ Your energy during the day</h2>
        <div class="energy-curve">${curve.slots.map(s => `
          <div><span class="col" style="height:${s.avg ? Math.round((s.avg - 1) / 2 * 50 + 10) : 0}%"></span>
          <b>${s.avg ?? '–'}</b><small class="muted">${s.label}<br>${s.count} taps</small></div>`).join('')}</div>
        <p class="small">${curve.best
          ? `You usually have the most energy in the <b>${curve.best.label.toLowerCase()}</b>: plan your hardest work then.`
          : 'Log your energy from Home a few times in the morning, afternoon and evening to see your peak.'}</p>
        <p class="muted small">1 = tired, 2 = OK, 3 = full of energy.</p>
      </section>` : '';

    root.innerHTML = `
      <h1>Insights</h1>
      <div class="row"><a class="btn" href="#/why">Why am I tired today?</a><a class="btn" href="#/report">📄 Monthly report</a></div>
      <p class="muted small">Patterns in your own data, not medical advice. A pattern is not a proof: the experiment is how you test it.</p>
      ${activeHTML}
      ${suggestionsHTML}
      ${chooserHTML}
      ${finished.length ? `<h2 class="section-title">Your results</h2>${finished.map(x => comparisonCard(x, compareExperiment(x, map))).join('')}` : ''}
      ${energyHTML}
      ${examHTML}
      ${summary ? summaryCard(summary) : ''}`;

    root.querySelectorAll('.start').forEach(btn => btn.addEventListener('click', () => {
      startExperiment(btn.dataset.type, btn.dataset.source, today);
      toast('Experiment started. Good luck!');
      draw();
      window.scrollTo(0, 0);
    }));
    root.querySelector('#stopExp')?.addEventListener('click', ev => {
      if (!confirm('Stop this experiment? It will not be compared.')) return;
      stopExperiment(ev.target.dataset.id);
      draw();
    });
  }

  draw();
}
