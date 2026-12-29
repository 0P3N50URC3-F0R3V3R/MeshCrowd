import test from 'node:test';
import assert from 'node:assert/strict';
import { precacheAssets, precacheDm } from './assetPrecache.mjs';

const detail = (prefix, emoji, stickers) => ({
  customEmoji: Array.from({ length: emoji }, (_, i) => ({ image_path: `/uploads/emoji/${prefix}${i}.png` })),
  stickers: Array.from({ length: stickers }, (_, i) => ({ image_path: `/uploads/stickers/${prefix}${i}.png` })),
});

function harness() {
  const started = [];
  const pending = [];
  const timers = [];
  return {
    started,
    opts: {
      load: (url) => { started.push(url); return new Promise((resolve, reject) => pending.push({ resolve, reject })); },
      defer: (fn) => timers.push(fn),
    },
    async idle() { while (timers.length) timers.shift()(); },
    async settle(ok = true) { const p = pending.shift(); if (ok) p.resolve(); else p.reject(new Error('net')); await new Promise((r) => setImmediate(r)); },
    get open() { return pending.length; },
  };
}

test('waits for idle, then loads two at a time, emoji first', async () => {
  const h = harness();
  precacheAssets(detail('a', 2, 2), h.opts);
  assert.equal(h.started.length, 0);
  await h.idle();
  assert.deepEqual(h.started, ['/uploads/emoji/a0.png', '/uploads/emoji/a1.png']);
  await h.settle();
  assert.equal(h.open, 2);
  assert.equal(h.started[2], '/uploads/stickers/a0.png');
  while (h.open) await h.settle();
});

test('a server switch drops what was queued; loaded files are not asked again', async () => {
  const h = harness();
  precacheAssets(detail('b', 5, 0), h.opts);
  await h.idle();
  precacheAssets(detail('c', 1, 0), h.opts);
  await h.idle();
  while (h.open) await h.settle();
  assert.deepEqual(h.started, ['/uploads/emoji/b0.png', '/uploads/emoji/b1.png', '/uploads/emoji/c0.png']);
  precacheAssets(detail('c', 1, 0), h.opts);
  await h.idle();
  assert.equal(h.started.length, 3);
});

test('a failed file is tried again next time', async () => {
  const h = harness();
  precacheAssets(detail('d', 1, 0), h.opts);
  await h.idle();
  await h.settle(false);
  precacheAssets(detail('d', 1, 0), h.opts);
  await h.idle();
  assert.equal(h.started.length, 2);
  await h.settle();
});

test('a file the worker already holds is not read again', async () => {
  const asked = [];
  globalThis.caches = { match: async (url) => (url.endsWith('held.png') ? {} : undefined) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(url); return new Response('x'); };
  const timers = [];
  precacheAssets({ customEmoji: [{ image_path: '/uploads/emoji/held.png' }, { image_path: '/uploads/emoji/new.png' }] }, { defer: (fn) => timers.push(fn) });
  timers.shift()();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(asked, ['/uploads/emoji/new.png']);
  globalThis.fetch = realFetch;
  delete globalThis.caches;
});

test('a conversation asks for both lists when idle and loads them together', async () => {
  const timers = [];
  const loaded = [];
  const api = {
    listDmEmoji: async () => ({ emoji: [{ image_path: '/uploads/emoji/dm.png' }] }),
    listAvailableStickers: async () => ({ stickers: [{ image_path: '/uploads/stickers/dm.png' }] }),
  };
  precacheDm(api, 1, { load: async (u) => { loaded.push(u); }, defer: (fn) => timers.push(fn) });
  assert.equal(loaded.length, 0);
  timers.shift()();
  await new Promise((r) => setImmediate(r));
  timers.shift()();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(loaded, ['/uploads/emoji/dm.png', '/uploads/stickers/dm.png']);
});
