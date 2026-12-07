// F9 – Study-break timer state, shared by the Tools screen and the reminder ticker.
// Kept in sessionStorage so it survives changing screen or reloading the page.

const KEY = 'studyTimer';

export const timer = JSON.parse(sessionStorage.getItem(KEY) || 'null')
  || { running: false, startMs: 0, work: 50, brk: 10, lastPhase: null, pendingFocus: null };

function persist() {
  sessionStorage.setItem(KEY, JSON.stringify(timer));
}

export function startTimer(work, brk) {
  Object.assign(timer, { running: true, startMs: Date.now(), work, brk, lastPhase: 'work' });
  persist();
}

export function stopTimer() {
  timer.running = false;
  persist();
}

// Id of the last study block that still needs a focus rating (M7 #14).
export function setPendingFocus(id) {
  timer.pendingFocus = id;
  persist();
}

export function setLastPhase(phase) {
  timer.lastPhase = phase;
  persist();
}
