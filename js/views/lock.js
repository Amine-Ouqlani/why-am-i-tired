// Lock screen shown at start-up when a PIN is set (F16).

import { getSettings } from '../store.js';
import { hashPin } from '../pin.js';
import { navigate } from '../util.js';

export function render(root) {
  root.innerHTML = `
    <section class="onboard">
      <div class="onboard-icon" aria-hidden="true">🔒</div>
      <h1>Enter your PIN</h1>
      <form id="lock" class="form">
        <input type="password" inputmode="numeric" name="pin" maxlength="6" autocomplete="off" aria-label="PIN" required>
        <p class="error" id="err" role="alert"></p>
        <button class="btn primary wide" type="submit">Unlock</button>
      </form>
      <a class="btn ghost" href="#/help">Need help?</a>
      <p class="muted small">Forgot your PIN? Clear this site's data in your browser settings (this deletes your entries).</p>
    </section>`;
  const input = root.querySelector('input');
  input.focus();
  root.querySelector('#lock').onsubmit = async (ev) => {
    ev.preventDefault();
    if (await hashPin(input.value) === getSettings().pinHash) {
      sessionStorage.setItem('unlocked', '1');
      navigate('#/home');
    } else {
      root.querySelector('#err').textContent = 'Wrong PIN.';
      input.value = '';
    }
  };
}
