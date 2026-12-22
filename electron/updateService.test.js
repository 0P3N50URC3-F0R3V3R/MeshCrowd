'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createUpdateService } = require('./updateService');

const PATTERN = /^MeshCrowd-Client-Portable-.*\.zip$/;
const BODY = Buffer.from('zip-bytes-zip-bytes');
const SHA = crypto.createHash('sha256').update(BODY).digest('hex');

function release(tag, digest) {
  return {
    tag_name: tag, draft: false, prerelease: false, html_url: `https://github.com/o/r/releases/tag/${tag}`,
    assets: [{ name: 'MeshCrowd-Client-Portable-3-33.zip', browser_download_url: 'https://dl.example/a.zip', size: BODY.length, digest }],
  };
}
const json = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body, body: null });
function stream(chunks, { stallAfter = -1 } = {}) {
  return {
    ok: true, status: 200, headers: { get: () => null },
    body: (async function* () {
      let i = 0;
      for (const c of chunks) { if (i++ === stallAfter) await new Promise(() => {}); yield c; }
      if (stallAfter === chunks.length) await new Promise(() => {});
    })(),
  };
}
function setup(over = {}) {
  const state = { updateChecks: true, updateIgnored: null, updateInstalledSha256: null, updateLastCheck: 0, ...(over.state || {}) };
  const prompts = [];
  const calls = [];
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
  const svc = createUpdateService({
    fetchImpl: async (url, init) => { calls.push({ url, init }); return over.fetchImpl(url, init, calls.length); },
    version: '3.32', assetPattern: PATTERN, repo: 'o/r',
    readState: () => state, writeState: (p) => Object.assign(state, p),
    now: () => 1000, random: () => 0, tempDir, onPrompt: (c) => prompts.push(c),
    apiTimeoutMs: 60, stallMs: 60, firstDelayMs: 5,
  });
  return { svc, state, prompts, calls, tempDir };
}
const abortable = (init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));

test('network failure is a silent error', async () => {
  const { svc, prompts } = setup({ fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  assert.equal((await svc.checkNow()).status, 'error');
  assert.equal(prompts.length, 0);
});

test('an exhausted rate limit reports when to retry and makes no further request', async () => {
  const reset = 5000;
  const { svc, calls } = setup({ fetchImpl: async () => json(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }) });
  const first = await svc.checkNow();
  assert.deepEqual([first.status, first.retryAt], ['rate-limited', reset * 1000]);
  assert.equal((await svc.checkNow()).status, 'rate-limited');
  assert.equal(calls.length, 1);
});

test('403 and 429 are errors without throwing', async () => {
  for (const code of [403, 429]) {
    const { svc } = setup({ fetchImpl: async () => json(code, null) });
    assert.equal((await svc.checkNow()).status, 'error');
  }
});

test('a request that never answers settles within the API timeout', async () => {
  const { svc } = setup({ fetchImpl: (u, init) => abortable(init) });
  const t0 = Date.now();
  assert.equal((await svc.checkNow()).status, 'error');
  assert.ok(Date.now() - t0 < 1000);
});

test('a newer release prompts once per session and records the check time', async () => {
  const { svc, prompts, state } = setup({ fetchImpl: async () => json(200, [release('v3.33', 'sha256:' + SHA)], { etag: 'W/"1"' }) });
  assert.equal((await svc.checkNow()).status, 'available');
  assert.equal(prompts.length, 1);
  assert.equal(state.updateLastCheck, 1000);
  await svc.checkNow();
  assert.equal(prompts.length, 1, 'the same candidate is not re-prompted automatically');
});

test('304 reuses the cached result and sends If-None-Match', async () => {
  let n = 0;
  const { svc, calls } = setup({ fetchImpl: async () => (++n === 1 ? json(200, [release('v3.33', 'sha256:' + SHA)], { etag: 'W/"1"' }) : json(304, null)) });
  await svc.checkNow();
  const r = await svc.checkNow();
  assert.equal(r.status, 'available');
  assert.equal(calls[1].init.headers['If-None-Match'], 'W/"1"');
});

test('equal version, no recorded hash: baseline recorded silently', async () => {
  const { svc, prompts, state } = setup({ fetchImpl: async () => json(200, [release('v3.32', 'sha256:' + SHA)]) });
  assert.equal((await svc.checkNow()).status, 'up-to-date');
  assert.equal(state.updateInstalledSha256, SHA);
  assert.equal(prompts.length, 0);
});

test('two simultaneous checks make one request', async () => {
  const { svc, calls } = setup({ fetchImpl: async () => json(200, []) });
  await Promise.all([svc.checkNow(), svc.checkNow()]);
  assert.equal(calls.length, 1);
});

test('start() with checks disabled schedules nothing', async () => {
  const { svc, calls } = setup({ state: { updateChecks: false }, fetchImpl: async () => json(200, []) });
  svc.start();
  await new Promise((r) => setTimeout(r, 40));
  svc.stop();
  assert.equal(calls.length, 0);
});

test('start() runs the first check after the first delay', async () => {
  const { svc, calls } = setup({ fetchImpl: async () => json(200, []) });
  svc.start();
  await new Promise((r) => setTimeout(r, 60));
  svc.stop();
  assert.equal(calls.length, 1);
});

const candidate = (sha) => ({ version: '3.33', tag: 'v3.33', prerelease: false, asset: { name: 'MeshCrowd-Client-Portable-3-33.zip', url: 'https://dl.example/a.zip', size: BODY.length, sha256: sha }, pageUrl: 'x' });

test('download with a matching digest returns the file', async () => {
  const { svc } = setup({ fetchImpl: async () => stream([BODY.subarray(0, 5), BODY.subarray(5)]) });
  const file = await svc.download(candidate(SHA));
  assert.deepEqual(fs.readFileSync(file), BODY);
});

test('a digest mismatch rejects and leaves no file', async () => {
  const { svc, tempDir } = setup({ fetchImpl: async () => stream([BODY]) });
  await assert.rejects(svc.download(candidate('0'.repeat(64))), { code: 'HASH_MISMATCH' });
  assert.deepEqual(fs.readdirSync(tempDir), []);
});

test('a stalled download rejects and cleans up', async () => {
  const { svc, tempDir } = setup({ fetchImpl: async () => stream([BODY], { stallAfter: 1 }) });
  await assert.rejects(svc.download(candidate(SHA)), { code: 'STALLED' });
  assert.deepEqual(fs.readdirSync(tempDir), []);
});

test('a candidate without a digest cannot be installed in-app', async () => {
  const { svc } = setup({ fetchImpl: async () => stream([BODY]) });
  await assert.rejects(svc.download(candidate(null)), { code: 'NO_DIGEST' });
});
