// M7 #20 – "Wrapped": a story-style recap of the semester, with a shareable image.
// The image contains only totals and averages: no journal, no good things, no dates of specific days.

import { allEntries, getStudyBlocks, getExperiments, getSettings } from '../store.js';
import { wrapped, semesterRange } from '../study.js';
import { esc, dateKey, parseKey } from '../util.js';
import { tr, locale } from '../i18n.js';

const monthName = m => parseKey(m + '-01').toLocaleDateString(locale(), { month: 'long' });

function slidesFor(w, label) {
  const s = [
    { big: label, text: 'Your semester in a few numbers. Tap to continue.' },
    { big: `${w.days}`, text: 'check-ins. Every one of them taught you something about yourself.' },
    { big: `${w.totalSleepHours} h`, text: `of sleep logged: ${w.avgSleep ?? '–'} h a night on average.` },
  ];
  if (w.bestMonth) s.push({ big: monthName(w.bestMonth), text: 'was your best month: higher mood, lower stress.' });
  if (w.bestHabit) s.push({ big: w.bestHabit, text: 'was the habit that helped you the most in your experiments.' });
  else if (w.experiments) s.push({ big: `${w.experiments}`, text: `experiment${w.experiments > 1 ? 's' : ''} finished. That's real self-research.` });
  if (w.energyPeak) s.push({ big: w.energyPeak, text: 'is when you have the most energy.' });
  if (w.studyHours) s.push({ big: `${w.studyHours} h`, text: 'of focused study with the timer, with real breaks.' });
  if (w.sportMinutes) s.push({ big: `${Math.round(w.sportMinutes / 60)} h`, text: 'of sport and movement.' });
  if (w.goodThings) s.push({ big: `${w.goodThings}`, text: 'good things written down. Remember them on harder days.' });
  if (w.moodChange != null && w.moodChange > 0) s.push({ big: `+${w.moodChange}`, text: 'points of mood between the start and the end of the semester. Well done.' });
  s.push({ big: '💙', text: 'Thanks for taking care of yourself. See you next semester.', last: true });
  return s;
}

function shareImage(w, label) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1080, 1350); grad.addColorStop(0, '#1F3A5F'); grad.addColorStop(1, '#2E7D5B');
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#fff'; g.textAlign = 'center';
  g.font = 'bold 64px system-ui, sans-serif'; g.fillText(tr('My semester'), 540, 150);
  g.font = '40px system-ui, sans-serif'; g.fillText(tr(label), 540, 215);
  const rows = [
    ['Check-ins', `${w.days}`], ['Sleep a night', `${w.avgSleep ?? '–'} h`],
    ...(w.studyHours ? [['Focused study', `${w.studyHours} h`]] : []),
    ...(w.sportMinutes ? [['Sport', `${Math.round(w.sportMinutes / 60)} h`]] : []),
    ...(w.energyPeak ? [['Energy peak', w.energyPeak]] : []),
    ...(w.bestHabit ? [['Best habit', w.bestHabit]] : []),
    ['Good things', `${w.goodThings}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 340 + i * 125;
    g.globalAlpha = .15; g.fillRect(120, y - 70, 840, 100); g.globalAlpha = 1;
    g.textAlign = 'left'; g.font = '40px system-ui, sans-serif'; g.fillText(tr(k), 160, y);
    g.textAlign = 'right'; g.font = 'bold 46px system-ui, sans-serif'; v = tr(v); g.fillText(v.length > 22 ? v.slice(0, 21) + '…' : v, 920, y);
  });
  g.textAlign = 'center'; g.font = '34px system-ui, sans-serif';
  g.fillText(tr('Why am I tired? · Balance Week'), 540, 1290);
  return new Promise(res => c.toBlob(res, 'image/png'));
}

export function render(root) {
  const today = dateKey();
  const range = semesterRange(today);
  const w = wrapped(allEntries(), getStudyBlocks(), getExperiments(), range.from, range.to);
  if (!w.enough) {
    root.innerHTML = `<h1>My semester</h1>
      <p class="card soft">Your recap appears after 7 check-ins this semester (now ${w.days}). Keep going!</p>
      <a class="btn ghost" href="#/progress">Back</a>`;
    return;
  }
  const name = getSettings().firstName;
  const slides = slidesFor(w, range.label);
  let i = 0;

  function draw() {
    const s = slides[i];
    root.innerHTML = `
      <div class="story" id="story" role="button" tabindex="0" aria-label="Next">
        <div class="story-bar">${slides.map((_, k) => `<span class="${k <= i ? 'on' : ''}"></span>`).join('')}</div>
        ${i === 0 && name ? `<p class="story-hi">${esc(name)},</p>` : ''}
        <p class="story-big">${esc(s.big)}</p>
        <p class="story-text">${esc(s.text)}</p>
        ${s.last ? `<div class="story-actions">
            <button class="btn primary" id="share">Share my recap</button>
            <button class="btn ghost" id="again">Watch again</button></div>
          <p class="story-note">The image only has totals and averages. No journal, no good things.</p>` : ''}
      </div>
      <a class="btn ghost" href="#/progress">Close</a>`;
    const story = root.querySelector('#story');
    story.onclick = ev => { if (ev.target.closest('button')) return; if (i < slides.length - 1) { i++; draw(); root.querySelector('#story').focus(); } };
    story.onkeydown = ev => { if ((ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowRight') && !ev.target.closest('button')) { ev.preventDefault(); story.click(); } };
    root.querySelector('#again')?.addEventListener('click', () => { i = 0; draw(); });
    root.querySelector('#share')?.addEventListener('click', async () => {
      const blob = await shareImage(w, range.label);
      if (window.AndroidApp) { // the app: Android's share menu
        const b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
        window.AndroidApp.shareImage('my-semester.png', b64); return;
      }
      const file = new File([blob], 'my-semester.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: tr('My semester') }); } catch { /* cancelled */ } return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-semester.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
  }
  draw();
}
