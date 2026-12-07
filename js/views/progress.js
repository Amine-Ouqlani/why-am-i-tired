// #5 streaks and badges, #18 Balance score history, sport summary.

import { allEntries, getExperiments } from '../store.js';
import { currentStreak, bestStreak, earnedBadges, balanceScore, scoreLabel } from '../wellbeing.js';
import { weekStart } from '../insights.js';
import { esc, dateKey, addDays, fmtDate } from '../util.js';

export function render(root) {
  const today = dateKey();
  const entries = allEntries();
  const badges = earnedBadges(entries, getExperiments(), today);
  const thisWeek = weekStart(today);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(thisWeek, -7 * (5 - i)));
  const scores = weeks.map(w => ({ w, s: balanceScore(entries, w) }));
  const latest = [...scores].reverse().find(x => x.s.enough);

  const last30 = entries.filter(e => e.date > addDays(today, -30) && e.sportMinutes > 0);
  const byType = {};
  for (const e of last30) byType[e.sportType || 'Other'] = (byType[e.sportType || 'Other'] || 0) + e.sportMinutes;

  root.innerHTML = `
    <h1>Progress</h1>
    <div class="row"><a class="btn primary" href="#/wrapped">✨ My semester recap</a><a class="btn" href="#/challenges">🎯 Challenges</a></div>
    <section class="card">
      <div class="quick">
        <div class="quick-item"><span class="big">🔥 ${currentStreak(entries, today)}</span><span class="muted">current streak</span></div>
        <div class="quick-item"><span class="big">${bestStreak(entries)}</span><span class="muted">best streak</span></div>
      </div>
    </section>

    <section class="card">
      <h2>Balance score</h2>
      ${latest ? `
        <p><span class="score-big">${latest.s.score}</span><span class="muted">/100 · ${scoreLabel(latest.s.score)}
          · week of ${esc(fmtDate(latest.w, { day: 'numeric', month: 'short' }))}</span></p>
        <table class="compare"><tbody>
          ${latest.s.parts.map(p => `<tr><td>${p.label}</td><td>${p.points == null ? '–' : p.points + ' / ' + p.max}</td>
            <td class="bar-cell"><span class="bar" style="width:${p.points == null ? 0 : Math.round(100 * p.points / p.max)}%"></span></td></tr>`).join('')}
        </tbody></table>
        <div class="score-weeks">${scores.map(({ w, s }) => `
          <div><span class="col" style="height:${s.enough ? Math.round(s.score * 0.65) : 0}%"></span>
          <small>${s.enough ? s.score : '–'}</small><small class="muted">${esc(fmtDate(w, { day: 'numeric', month: 'short' }))}</small></div>`).join('')}
        </div>`
        : '<p class="muted">Your score appears after 4 check-ins in the same week (Monday to Sunday).</p>'}
      <p class="muted small">Out of 100: sleep duration 25, regular bedtime 15, sleep quality 15, low stress 15, mood 10,
      time with others 10, physical activity 10. It's a guide to see trends, not a grade.</p>
    </section>

    <section class="card">
      <h2>Sport – last 30 days</h2>
      ${last30.length
        ? `<p><b>${last30.reduce((s, e) => s + e.sportMinutes, 0)} minutes</b> over ${last30.length} days.</p>
           <ul class="exp-list">${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([t, m]) =>
             `<li><span>${esc(t)}</span><b>${m} min</b></li>`).join('')}</ul>`
        : '<p class="muted">When you answer "Yes" to "physically active" in the check-in, you can add what you did and for how long.</p>'}
    </section>

    <h2 class="section-title">Badges · ${badges.filter(b => b.earned).length}/${badges.length}</h2>
    <div class="badges">
      ${badges.map(b => `<div class="badge ${b.earned ? 'on' : ''}">
        <span class="icon">${b.earned ? b.icon : '🔒'}</span><b>${b.title}</b><small class="muted">${b.how}</small></div>`).join('')}
    </div>`;
}
