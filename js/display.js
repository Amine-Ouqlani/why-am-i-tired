// M8 #22 – Display options: text size, high contrast, less motion.
// Stored apart from the health data (like the language), so they work before consent.

const KEY = 'whyamitired.display';
const DEFAULT = { size: 'normal', contrast: false, lessMotion: false };

export const TEXT_SIZES = { normal: 'Normal', large: 'Large', xlarge: 'Extra large' };

export function getDisplay() {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULT }; }
}

export function setDisplay(patch) {
  localStorage.setItem(KEY, JSON.stringify({ ...getDisplay(), ...patch }));
  applyDisplay();
}

export function applyDisplay() {
  const d = getDisplay(), html = document.documentElement;
  html.classList.toggle('text-large', d.size === 'large');
  html.classList.toggle('text-xlarge', d.size === 'xlarge');
  html.classList.toggle('high-contrast', d.contrast);
  html.classList.toggle('less-motion', d.lessMotion);
}
