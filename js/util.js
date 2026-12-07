import { locale, tr } from './i18n.js';

// Small helpers used everywhere: dates, times, HTML escaping, toasts.

// Escape user text before putting it in HTML (prevents broken pages / injection).
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// ---- Dates are stored as "YYYY-MM-DD" strings (local time) ----
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

// Number of days from key a to key b (b - a).
export function daysBetween(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}

export function fmtDate(key, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseKey(key).toLocaleDateString(locale(), opts);
}

// ---- Times are stored as "HH:MM" strings ----
export function hhmm(d = new Date()) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

export function toMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// Sleep duration in minutes. Handles nights that cross midnight
// (bed 23:30, wake 07:00 -> 450 min).
export function sleepMinutes(bedtime, wakeTime) {
  if (!bedtime || !wakeTime) return null;
  let d = toMinutes(wakeTime) - toMinutes(bedtime);
  if (d < 0) d += 24 * 60; // equal times = 0, not 24 h
  return d;
}

export function fmtDuration(min) {
  if (min == null) return '–';
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

// ---- Small UI helpers ----
export function toast(message, ms = 2500) {
  const el = document.getElementById('toast');
  el.textContent = tr(message);
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
