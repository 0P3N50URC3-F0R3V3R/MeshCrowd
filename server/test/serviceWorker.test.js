'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ORIGIN = 'https://chat.test';
const SOURCE = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'sw.js'), 'utf8');

function worker() {
  const files = { build: 'a', '/js/api.js': 'v1', '/m/': 'page1', '/': 'desktop', '/lang/en.json': 'words1' };
  const calls = [];
  const stores = new Map();
  const abs = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).href;
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: async (r) => store.get(abs(r))?.clone(),
      put: async (r, res) => { store.set(abs(r), res); },
      delete: async (r) => store.delete(abs(r)),
      keys: async () => [...store.keys()].map((url) => ({ url })),
    };
  };
  const fetch = async (r) => {
    const p = new URL(abs(r)).pathname;
    calls.push(p);
    if (files.offline || files.cut === p) throw new Error('offline');
    const body = p === '/api/build' ? JSON.stringify({ build: files.build }) : files[p];
    const headers = files.etags && body !== undefined ? { ETag: `"${body}"` } : {};
    const res = new Response(body ?? 'missing', { status: body === undefined ? 404 : 200, headers });
    const clone = res.clone.bind(res);
    Object.defineProperty(res, 'type', { value: 'basic' });
    res.clone = () => Object.defineProperty(clone(), 'type', { value: 'basic' });
    return res;
  };
  const handlers = {};
  const self = { location: new URL(ORIGIN), addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  class Req { constructor(url) { this.url = new URL(url, ORIGIN).href; this.method = 'GET'; this.headers = new Headers(); } }
  vm.runInNewContext(SOURCE, { self, caches: { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) }, fetch, Request: Req, Response, URL, Headers, Promise });

  const get = async (p, mode = 'no-cors') => {
    const waits = [];
    let answer;
    const request = Object.assign(new Req(p), { mode });
    handlers.fetch({ request, respondWith: (x) => { answer = x; }, waitUntil: (x) => waits.push(x) });
    const text = await (await answer).text();
    await Promise.all(waits);
    return text;
  };
  const activate = async () => { let done; handlers.activate({ waitUntil: (x) => { done = x; } }); await done; };
  return { files, calls, get, stores, activate };
}

test('cached app files are served without asking the network again', async () => {
  const sw = worker();
  await sw.get('/js/api.js');
  sw.calls.length = 0;
  assert.equal(await sw.get('/js/api.js'), 'v1');
  assert.deepEqual(sw.calls, []);
});

test('opening the page asks one question; a new server build refreshes the cached files for the next start', async () => {
  const sw = worker();
  await sw.get('/m/', 'navigate');
  await sw.get('/js/api.js');
  await sw.get('/m/', 'navigate');
  sw.calls.length = 0;
  await sw.get('/m/', 'navigate');
  assert.deepEqual(sw.calls, ['/api/build']);

  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2', '/m/': 'page2' });
  assert.equal(await sw.get('/m/', 'navigate'), 'page1');
  assert.equal(await sw.get('/m/', 'navigate'), 'page2');
  assert.equal(await sw.get('/js/api.js'), 'v2');
});

test('a refresh cut off by the network keeps the old files and is retried', async () => {
  const sw = worker();
  await sw.get('/m/', 'navigate');
  await sw.get('/js/api.js');
  await sw.get('/m/', 'navigate');
  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2', offline: true });
  await sw.get('/m/', 'navigate');
  assert.equal(await sw.get('/js/api.js'), 'v1');
  sw.files.offline = false;
  await sw.get('/m/', 'navigate');
  await sw.get('/m/', 'navigate');
  assert.equal(await sw.get('/js/api.js'), 'v2');
});

test('a refresh stopped halfway goes on where it was, and swaps everything at once', async () => {
  const sw = worker();
  await sw.get('/m/', 'navigate');
  await sw.get('/js/api.js');
  await sw.get('/m/', 'navigate');
  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2', '/m/': 'page2', cut: '/js/api.js' });
  await sw.get('/m/', 'navigate');
  assert.equal(await sw.get('/m/'), 'page1');
  sw.files.cut = null;
  sw.calls.length = 0;
  await sw.get('/m/', 'navigate');
  assert.deepEqual(sw.calls, ['/api/build', '/js/api.js']);
  assert.deepEqual([await sw.get('/m/', 'navigate'), await sw.get('/js/api.js')], ['page2', 'v2']);
});

test('a running page keeps the files it started with; the next page load gets the new ones', async () => {
  const sw = worker();
  await sw.get('/js/api.js');
  await sw.get('/m/', 'navigate');
  await sw.get('/m/', 'navigate');
  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2' });
  await sw.get('/m/', 'navigate');
  assert.equal(await sw.get('/js/api.js'), 'v1');
  assert.equal(await sw.get('/', 'navigate'), 'desktop');
  assert.equal(await sw.get('/js/api.js'), 'v2');
});

test('the desktop page checks for a new build as well', async () => {
  const sw = worker();
  await sw.get('/js/api.js');
  await sw.get('/', 'navigate');
  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2' });
  await sw.get('/', 'navigate');
  await sw.get('/', 'navigate');
  assert.equal(await sw.get('/js/api.js'), 'v2');
});

test('language files, editable in the admin panel, are still re-checked', async () => {
  const sw = worker();
  await sw.get('/lang/en.json');
  sw.files['/lang/en.json'] = 'words2';
  assert.equal(await sw.get('/lang/en.json'), 'words1');
  assert.equal(await sw.get('/lang/en.json'), 'words2');
});

test('only the files that changed are put aside and swapped in', async () => {
  const sw = worker();
  sw.files.etags = true;
  await sw.get('/m/', 'navigate');
  await sw.get('/js/api.js');
  await sw.get('/m/', 'navigate');
  Object.assign(sw.files, { build: 'b', '/js/api.js': 'v2' });
  await sw.get('/m/', 'navigate');
  const staged = [...sw.stores.get('mc-next-b').keys()].map((u) => new URL(u).pathname);
  assert.deepEqual(staged.sort(), ['/__build', '/js/api.js']);
  await sw.get('/m/', 'navigate');
  assert.equal(await sw.get('/js/api.js'), 'v2');
});

test('emoji and stickers have a cache of their own, which activation keeps', async () => {
  const sw = worker();
  sw.files['/uploads/emoji/a.png'] = 'emoji';
  await sw.get('/uploads/emoji/a.png');
  await sw.get('/js/api.js');
  assert.deepEqual([...sw.stores.get('mc-emoji-v1').keys()].map((u) => new URL(u).pathname), ['/uploads/emoji/a.png']);
  await sw.activate();
  assert.ok(sw.stores.has('mc-emoji-v1'));
  sw.calls.length = 0;
  assert.equal(await sw.get('/uploads/emoji/a.png'), 'emoji');
  assert.deepEqual(sw.calls, []);
});
