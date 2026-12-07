// M8 – Languages (English / French).
//
// How it works: the screens are written in English. When French is chosen, every text that appears
// on the page (and messages, confirmations, notifications) is looked up in the dictionary js/lang/fr.js.
//
// Dictionary entries are [english, french]. Inside an entry:
//   {0} {1} ...  stand for a number or a time (7, 7.5, 07:30, 6h30) – copied into the French text
//   {a} {b} ...  stand for any text (e.g. an experiment name) – that text is translated too
// Entries with {a}/{b} must match the WHOLE text of an element; the others are replaced wherever they appear.
// A text that is not in the dictionary stays in English (tests/i18n-check helps find them).
// Text inside an element with translate="no" (your own notes, names, labels) is never changed.

import FR from './lang/fr.js';

const KEY = 'whyamitired.lang';

export const LANGS = { en: 'English', fr: 'Français' };

export function getLang() {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  if (saved === 'en' || saved === 'fr') return saved;
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return nav.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export function setLang(lang) {
  localStorage.setItem(KEY, lang);
}

export const locale = () => (getLang() === 'fr' ? 'fr-FR' : 'en-GB');

// ---------- compile the dictionary ----------
const NUM = '(\\d+(?:[.,:h]\\d+)*)';
const TXT = '(.+?)';
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Order of matching: 1) an entry equal to the whole text, 2) entries with {a}/{b} (whole text, most specific first),
// 3) phrases replaced wherever they appear inside the text (longest first).
// A single word (e.g. "No", "Start") is only translated when it is the whole text, never inside a sentence.
function compile(entries) {
  const exact = [], whole = [], parts = [];
  for (const [en, fr] of entries) {
    const order = [];
    const body = escapeRe(en).replace(/\\\{([0-9a-z])\\\}/g, (_, k) => { order.push(k); return /\d/.test(k) ? NUM : TXT; });
    const len = en.replace(/\{[0-9a-z]\}/g, '').length; // literal text only: more literal text = more specific
    const anchored = { re: new RegExp('^\\s*' + body + '\\s*$'), order, fr, len };
    if (order.some(k => /[a-z]/.test(k))) { whole.push(anchored); continue; }
    exact.push(anchored);
    if (!/\s/.test(en.trim())) continue;
    let re = body;
    if (/^\w/.test(en)) re = '(?<![\\w])' + re;
    if (/\w$/.test(en)) re += '(?![\\w])';
    parts.push({ re: new RegExp(re, 'g'), order, fr, len });
  }
  const bySpecific = (a, b) => b.len - a.len;
  return { exact: exact.sort(bySpecific), whole: whole.sort(bySpecific), parts: parts.sort(bySpecific) };
}

let dict = null;
const dictionary = () => (dict ||= compile(FR));

function fill(entry, groups) {
  let out = entry.fr;
  entry.order.forEach((k, i) => {
    let v = groups[i];
    // A list like "sleep quality, mood" is translated item by item.
    v = /\d/.test(k) ? frNumber(v) : v.split(', ').map(tr).join(', ');
    out = out.split('{' + k + '}').join(v);
  });
  return out;
}

const frNumber = s => s.replace(/(\d)\.(\d)/g, '$1,$2');

// Translate one string. In English it is returned unchanged.
export function tr(s) {
  if (s == null || getLang() !== 'fr') return s;
  // Line breaks and indentation from the source code don't matter on screen: compare on single spaces.
  const text = String(s).replace(/\s+/g, ' ');
  if (!/[A-Za-z]/.test(text)) return frNumber(text);
  const { exact, whole, parts } = dictionary();
  for (const e of [...exact, ...whole]) {
    const m = text.match(e.re);
    if (m) return fill(e, m.slice(1));
  }
  // Replace known phrases; protect what is already translated so it is not translated twice.
  const done = [];
  let out = text;
  for (const e of parts) {
    if (!e.re.test(out)) { e.re.lastIndex = 0; continue; }
    e.re.lastIndex = 0;
    out = out.replace(e.re, (...m) => { done.push(fill(e, m.slice(1, 1 + e.order.length))); return `\u0001${done.length - 1}\u0002`; });
  }
  out = out.replace(/\u0001(\d+)\u0002/g, (_, i) => done[i]);
  return frNumber(out);
}

// ---------- translate the page ----------
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const original = new WeakMap(); // node -> { en, fr } so a text is never translated twice

function skip(el) {
  return !el || el.closest('[translate="no"], script, style, textarea');
}

function translateTextNode(node) {
  const cur = node.data;
  const known = original.get(node);
  if (known && known.fr === cur) return;
  if (!/[A-Za-z]/.test(cur) && !/\d\.\d/.test(cur)) return;
  // Keep the spaces at the edges: they separate this text from its neighbours (<b>Try:</b> Choose…).
  const [, lead, , trail] = cur.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const t = tr(cur);
  const fr = t === cur ? cur : lead + t.trim() + trail;
  original.set(node, { en: cur, fr });
  if (fr !== cur) node.data = fr;
}

// Attributes (placeholder, aria-label…) are translated everywhere except in translate="no",
// including on text boxes, whose typed content is never touched.
function translateElementAttrs(el) {
  if (el.closest('[translate="no"]')) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a), fr = tr(v);
    if (fr !== v) el.setAttribute(a, fr);
  }
}

export function translateTree(root) {
  if (getLang() !== 'fr' || !root) return;
  if (root.nodeType === 3) { if (!skip(root.parentElement)) translateTextNode(root); return; }
  if (root.nodeType !== 1) return;
  translateElementAttrs(root);
  if (skip(root)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: n => {
      if (n.nodeType === 1 && n.matches('textarea')) { translateElementAttrs(n); return NodeFilter.FILTER_REJECT; }
      return n.nodeType === 1 && skip(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 3) translateTextNode(n); else translateElementAttrs(n);
  }
}

// Watch the page: every new or changed text is translated as soon as it appears.
export function startTranslation() {
  if (getLang() !== 'fr') return;
  document.documentElement.lang = 'fr';
  document.title = tr(document.title);
  translateTree(document.body);
  const obs = new MutationObserver(list => {
    obs.disconnect();
    for (const m of list) {
      if (m.type === 'characterData') translateTree(m.target);
      else if (m.type === 'attributes') translateElementAttrs(m.target);
      else m.addedNodes.forEach(translateTree);
    }
    observe();
  });
  const observe = () => obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  observe();
  // Browser dialogs.
  const c = window.confirm.bind(window), a = window.alert.bind(window);
  window.confirm = msg => c(tr(msg));
  window.alert = msg => a(tr(msg));
}
