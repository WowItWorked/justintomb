// Saves on the device only. Falls back to memory when storage is empty, blocked or full.
// With ?debug in the address a separate set of saves is used, so testing never touches real progress.
const PREFIX = new URLSearchParams(location.search).has('debug') ? 'jitdbg.' : 'jit.';
let mem = {};
let ok = true;
try {
  localStorage.setItem(PREFIX + 'test', '1');
  localStorage.removeItem(PREFIX + 'test');
} catch (e) { ok = false; }

export const store = {
  get(key, fallback) {
    try {
      let v = ok ? localStorage.getItem(PREFIX + key) : null;
      if (v == null) v = mem[key];
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    const s = JSON.stringify(value);
    mem[key] = s;
    if (ok) { try { localStorage.setItem(PREFIX + key, s); } catch (e) { /* keep the in-memory copy */ } }
  },
  // Erases everything this game has saved on this device.
  clear() {
    mem = {};
    if (!ok) return;
    try {
      const mine = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIX)) mine.push(k); }
      mine.forEach(k => localStorage.removeItem(k));
    } catch (e) { /* nothing to erase */ }
  }
};
