import { bus } from './bus.js';
import { emptyLog, heartbeat, connected, returned } from './offlineLog.mjs';

const KEY = 'dismesh.offlineLog';
const BEAT_MS = 10000;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && Array.isArray(raw.windows)) return raw;
  } catch { /* unreadable or blocked storage: start fresh */ }
  return emptyLog();
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
}

// Per-device record of the periods this client had no live socket. The page start itself counts as
// "connecting", so the gap since the last heartbeat is already known before the first chat opens.
let log = connected(load(), Date.now());
let live = false;
save();

// The phone app keeps its socket open in the background, so there a hidden page counts as offline too.
const phone = location.pathname.startsWith('/m');
let away = phone && document.hidden;
const present = () => live && !away;

bus.on('ws:open', () => { live = true; if (!away) { log = connected(log, Date.now()); save(); } });
bus.on('ws:close', () => { live = false; });
bus.on('ws:message', () => { if (present()) log = heartbeat(log, Date.now()); });
setInterval(() => { if (present()) { log = heartbeat(log, Date.now()); save(); } }, BEAT_MS);
addEventListener('pagehide', () => { if (present()) { log = heartbeat(log, Date.now()); save(); } });
if (phone) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (present()) { log = heartbeat(log, Date.now()); save(); }
      away = true;
    } else if (away) {
      away = false;
      log = returned(log, Date.now());
      save();
    }
  });
}

export const offlineWindows = () => log.windows;
