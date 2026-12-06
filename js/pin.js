// Optional PIN (F16). The PIN is never stored: only a SHA-256 hash of it.
// Note: this is a privacy screen (stops someone opening the app on your phone),
// not encryption of the stored data.

export const PIN_SUPPORTED = Boolean(globalThis.crypto?.subtle);

export async function hashPin(pin) {
  const bytes = new TextEncoder().encode('why-am-i-tired:' + pin);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function validPin(pin) {
  return /^\d{4,6}$/.test(pin);
}
