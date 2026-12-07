// #3 – "Why am I tired today?": the most likely reasons, from the last 3 days. Works from day 1.

import { allEntries } from '../store.js';
import { diagnose } from '../wellbeing.js';
import { dateKey } from '../util.js';

const TIPS = {
  shortNight: 'Tonight, aim for bed 30–60 minutes earlier. A 20-minute nap before 4 pm can help today.',
  shortSleep: 'Try the bedtime calculator in Tools and protect 7 hours or more for a few nights.',
  irregular: 'Pick one bedtime and keep it (±30 min) for a week, even on weekends.',
  lateBed: 'Start winding down 30 minutes earlier: dim lights, no screens.',
  lateCaffeine: 'Today, have your last coffee, tea or energy drink before 2 pm.',
  longNap: 'If you nap, keep it under 30 minutes and before 4 pm.',
  phone: 'Leave your phone out of reach once you are in bed (charge it across the room).',
  poorQuality: 'Keep your room dark, cool and quiet. If it lasts, talk to the student health service.',
  stress: 'Try the breathing exercise, and talk to someone you trust. "Need help?" lists who to call.',
  noActivity: 'A 20-minute walk today, ideally outside in daylight.',
  meals: 'Eat a real lunch today, away from your screen.',
  water: 'Keep a bottle on your desk and aim for 6 glasses today.',
};

export function render(root) {
  const d = diagnose(allEntries(), dateKey());
  root.innerHTML = `
    <h1>Why am I tired?</h1>
    ${!d.enough
      ? `<p class="card soft">The app needs at least one check-in or one night of sleep to answer.
           Do today's check-in, then come back.</p>
         <a class="btn primary" href="#/checkin">Do my check-in</a>`
      : d.reasons.length
        ? `<p class="muted">Based on your last ${d.days} day${d.days > 1 ? 's' : ''}. The most likely reasons first:</p>
           ${d.reasons.map((r, i) => `
             <section class="card">
               <h2>${i + 1}. ${r.text}</h2>
               <p><b>Try:</b> ${TIPS[r.id]}</p>
             </section>`).join('')}`
        : `<section class="card done"><h2>Nothing stands out</h2>
             <p>Your last days look balanced: enough sleep, regular hours, no late caffeine.
             Tiredness can also come from a cold, a heavy period of work or your mood.
             If it lasts more than 2 weeks, talk to a doctor or the student health service.</p></section>`}
    <p class="muted small">These are likely reasons, not a medical diagnosis. The more you log, the more precise it gets.</p>
    <div class="row"><a class="btn ghost" href="#/home">Back</a><a class="btn ghost" href="#/help">Need help?</a></div>`;
}
