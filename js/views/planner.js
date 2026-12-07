// M7 #12 – Planner: classes, deadlines, events (+ exams from Tools), with a warning on heavy weeks.

import { getPlans, addPlan, removePlan, getExams } from '../store.js';
import { allItems, loadFor, PLAN_TYPES } from '../study.js';
import { weekStart } from '../insights.js';
import { esc, dateKey, addDays, fmtDate, toast } from '../util.js';

export function render(root) {
  function draw() {
    const today = dateKey();
    const plans = getPlans(), exams = getExams();
    const monday = weekStart(today);
    const weeks = [0, 1, 2, 3].map(i => {
      const from = addDays(monday, 7 * i);
      const load = loadFor(plans, exams, from);
      load.items = load.items.filter(x => x.date >= today);
      return load;
    });
    const next7 = loadFor(plans, exams, today);

    root.innerHTML = `
      <h1>Planner</h1>
      ${next7.heavy ? `<section class="card heavy">
          <h2>⚠ Heavy week ahead</h2>
          <p>In the next 7 days: ${[next7.exams && `${next7.exams} exam${next7.exams > 1 ? 's' : ''}`,
            next7.deadlines && `${next7.deadlines} deadline${next7.deadlines > 1 ? 's' : ''}`].filter(Boolean).join(' and ')}.
          This is when students cut sleep first, and it costs more than it gives.</p>
          <p><b>Protect:</b> 7 hours of sleep, real meals, and short breaks (the study timer helps).
          Start the biggest task first.</p>
        </section>` : ''}

      <section class="card">
        <h2>Add to my planner</h2>
        <form id="planForm" class="form">
          <div class="seg" id="typePick">
            ${['deadline', 'class', 'event'].map((t, i) => `<button type="button" data-type="${t}" class="${i ? '' : 'sel'}">${PLAN_TYPES[t].icon} ${PLAN_TYPES[t].label}</button>`).join('')}
          </div>
          <div class="row">
            <label>Date <input type="date" name="date" min="${today}" required></label>
            <label>Time <span class="muted small">(optional)</span><input type="time" name="time"></label>
          </div>
          <label>What <input type="text" name="label" maxlength="60" required placeholder="e.g. Signals report"></label>
          <button class="btn" type="submit">Add</button>
        </form>
        <p class="muted small">Exams are added in Tools and appear here too.</p>
      </section>

      ${weeks.map((w, i) => `
        <section class="card ${w.heavy ? 'warn-soft' : ''}">
          <h2>${i === 0 ? 'This week' : i === 1 ? 'Next week' : 'Week of ' + esc(fmtDate(w.from, { day: 'numeric', month: 'short' }))}
            ${w.heavy ? '<span class="tag">Heavy</span>' : ''}</h2>
          ${w.items.length ? `<ul class="exam-list">${w.items.map(x => `
            <li><div>${PLAN_TYPES[x.type].icon} <b ${x.label ? 'translate="no"' : ''}>${esc(x.label || PLAN_TYPES[x.type].label)}</b><br>
              <span class="muted small">${esc(fmtDate(x.date))}${x.time ? ' · ' + x.time : ''}</span></div>
              ${x.type === 'exam' ? '<a class="btn small ghost" href="#/tools">Edit</a>'
                : `<button class="btn small ghost" data-del="${x.id}" aria-label="Delete">✕</button>`}</li>`).join('')}</ul>`
            : '<p class="muted">Nothing planned.</p>'}
        </section>`).join('')}`;

    let type = 'deadline';
    root.querySelector('#typePick').onclick = ev => {
      const b = ev.target.closest('[data-type]'); if (!b) return;
      type = b.dataset.type;
      root.querySelectorAll('#typePick button').forEach(x => x.classList.toggle('sel', x === b));
    };
    root.querySelector('#planForm').onsubmit = ev => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      addPlan({ date: f.get('date'), time: f.get('time'), type, label: f.get('label') });
      toast('Added'); draw();
    };
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('Delete this item?')) { removePlan(b.dataset.del); draw(); }
    });
  }
  draw();
}
