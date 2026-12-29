// Fetches a server's emoji and sticker files ahead of use, so pickers and messages do not wait for
// them one screenful at a time. Two at once and only when idle: the API calls keep the connections.
const CONCURRENCY = 2;
const done = new Set();
let queue = [];
let active = 0;
let waiting = false;

const whenIdle = (fn) => setTimeout(() => (globalThis.requestIdleCallback || setTimeout)(fn), 1500);

async function loadUrl(url) {
  // On phones the worker's copy stays; reading all of them again would slow every start.
  if (await globalThis.caches?.match(url)) return;
  const res = await fetch(url, { priority: 'low' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await res.arrayBuffer();
}

function pump(load) {
  while (active < CONCURRENCY && queue.length) {
    const url = queue.shift();
    if (done.has(url)) continue;
    done.add(url);
    active += 1;
    load(url).catch(() => done.delete(url)).finally(() => { active -= 1; pump(load); });
  }
}

export function precacheAssets(detail, { load = loadUrl, defer = whenIdle } = {}) {
  if (globalThis.navigator?.connection?.saveData) return;
  queue = [...(detail?.customEmoji || []), ...(detail?.stickers || [])].map((a) => a.image_path).filter((u) => u && !done.has(u));
  if (waiting || !queue.length) return;
  waiting = true;
  defer(() => { waiting = false; pump(load); });
}

// A conversation can use the emoji and stickers of every shared server, listed by two requests of their own.
export function precacheDm(api, dmId, opts = {}) {
  (opts.defer || whenIdle)(() => Promise.all([api.listDmEmoji(dmId), api.listAvailableStickers()])
    .then(([e, s]) => precacheAssets({ customEmoji: e.emoji, stickers: s.stickers }, opts))
    .catch(() => {}));
}
