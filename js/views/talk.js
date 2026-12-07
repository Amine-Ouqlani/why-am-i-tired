// M8 #15 – "Talk to someone": a short guided path from how you feel to the right person.
// To be checked with the student health service before Balance Week (see README).

import { HELP_CONTACTS } from '../config.js';
import { esc } from '../util.js';

const STEPS = {
  urgent: {
    title: 'Call now',
    intro: 'You matter, and you don\'t have to go through this alone. Talk to someone right now:',
    people: [
      { icon: '📞', who: '3114 – National suicide prevention line', what: 'Free, 24/7, confidential. Trained professionals who listen without judging.', tel: '3114' },
      { icon: '🚑', who: '15 – SAMU (medical emergency)', what: 'If you are in danger or have hurt yourself.', tel: '15' },
      { icon: '🫂', who: 'Someone near you', what: 'Ask a friend, a flatmate or a family member to stay with you.' },
    ],
  },
  long: {
    title: 'It has been hard for a while',
    intro: 'When it lasts more than two weeks, a professional can really help. It\'s normal to ask, and it\'s often free for students:',
    people: [
      { icon: '🏥', who: 'Student health service', what: 'Free consultations with a doctor, a nurse or a psychologist. Confidential.', health: true },
      { icon: '🧠', who: 'A psychologist', what: 'Free sessions for students exist in France: ask the student health service or your doctor how to get them.' },
      { icon: '👩‍⚕️', who: 'Your doctor', what: 'You can talk about sleep, mood or stress, not only physical illness.' },
      { icon: '📞', who: '3114', what: 'Also for talking when it feels too heavy, any time.', tel: '3114' },
    ],
  },
  low: {
    title: 'A bit low or stressed',
    intro: 'That happens to everyone, especially around exams. Small steps help:',
    people: [
      { icon: '🫂', who: 'A friend or someone you trust', what: 'Just saying "I\'m having a hard week" often helps. You don\'t need a solution, just someone who listens.' },
      { icon: '🎓', who: 'Your tutor or a teacher you trust', what: 'If work is the problem, they can help with deadlines and planning.' },
      { icon: '🌙', who: 'A student listening line', what: 'Some student associations run evening listening lines, by students, for students. Ask your student union.' },
    ],
    tools: true,
  },
  friend: {
    title: 'I\'m worried about a friend',
    intro: 'You don\'t have to be an expert. Being there is already a lot:',
    people: [
      { icon: '👂', who: 'Listen', what: 'Ask "How are you, really?" and listen without judging or giving advice straight away.' },
      { icon: '🤝', who: 'Suggest help, together', what: 'Offer to go with them to the student health service, or to call together.' },
      { icon: '📞', who: '3114 is also for you', what: 'You can call to get advice on how to help someone you are worried about.', tel: '3114' },
      { icon: '🚑', who: 'If they are in danger', what: 'Call 15 or 112 and stay with them.', tel: '15' },
    ],
  },
};

const CHOICES = [
  ['urgent', '🆘', 'I\'m thinking about hurting myself, or I feel in danger'],
  ['long', '🌧', 'It has been hard for more than two weeks'],
  ['low', '🌥', 'I feel a bit low or stressed'],
  ['friend', '🫂', 'I\'m worried about a friend'],
];

export function render(root, params) {
  const step = STEPS[params.step];
  const health = HELP_CONTACTS.find(c => /health/i.test(c.name));

  if (!step) {
    root.innerHTML = `
      <h1>Talk to someone</h1>
      <p>Talking helps, but it's not always easy to know who to talk to. How do you feel right now?</p>
      <div class="talk-choices">${CHOICES.map(([id, icon, label]) => `
        <a class="talk-choice ${id === 'urgent' ? 'urgent' : ''}" href="#/talk?step=${id}">
          <span class="icon" aria-hidden="true">${icon}</span><span>${label}</span></a>`).join('')}
      </div>
      <p class="muted small">Nothing you choose here is saved.</p>
      <a class="btn ghost" href="#/help">All help contacts</a>`;
    return;
  }

  root.innerHTML = `
    <h1>${step.title}</h1>
    <p>${step.intro}</p>
    ${step.people.map(p => `
      <section class="card contact ${p.tel === '3114' && params.step === 'urgent' ? 'heavy' : ''}">
        <h2><span aria-hidden="true">${p.icon}</span> ${p.who}</h2>
        <p class="muted">${p.what}</p>
        ${p.tel ? `<a class="btn primary" href="tel:${p.tel}">Call ${p.tel}</a>` : ''}
        ${p.health && health?.phone ? `<a class="btn primary" href="tel:${esc(health.phone)}">Call ${esc(health.phone)}</a>` : ''}
      </section>`).join('')}
    ${step.tools ? `<section class="card soft">
        <h2>Right now</h2>
        <div class="row"><a class="btn" href="#/breathe">◯ Breathing exercise</a><a class="btn" href="#/goodthings">✿ My good things</a></div>
      </section>` : ''}
    <div class="row"><a class="btn ghost" href="#/talk">Back</a><a class="btn ghost" href="#/help">All help contacts</a></div>`;
}
