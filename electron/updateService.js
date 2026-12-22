'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pickCandidate, decide, nextDelayMs } = require('./updateCheck');

const FIRST_DELAY_MS = 60000;
const API_TIMEOUT_MS = 10000;
const STALL_MS = 30000;

function codeError(code, message) { return Object.assign(new Error(message || code), { code }); }

// Fetches GitHub releases on a schedule and tells the host when an update is worth offering.
// Every failure is swallowed into { status: 'error' }; nothing here may throw into the app.
function createUpdateService(opts) {
  const {
    fetchImpl, version, assetPattern, repo, readState, writeState, now, random, tempDir, onPrompt,
    apiBase = 'https://api.github.com', apiTimeoutMs = API_TIMEOUT_MS, stallMs = STALL_MS, firstDelayMs = FIRST_DELAY_MS,
  } = opts;

  let timer = null;
  let stopped = true;
  let inflight = null;
  let etag = null;
  let cachedReleases = null;
  const prompted = new Set();

  async function fetchReleases() {
    const ctl = new AbortController();
    const kill = setTimeout(() => ctl.abort(), apiTimeoutMs);
    try {
      const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'MeshCrowd-Updater' };
      if (etag && cachedReleases) headers['If-None-Match'] = etag;
      const res = await fetchImpl(`${apiBase}/repos/${repo}/releases?per_page=30`, { headers, signal: ctl.signal });
      if (res.status === 304 && cachedReleases) return cachedReleases;
      if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0' && Number(res.headers.get('x-ratelimit-reset'))) {
        throw Object.assign(new Error('rate limited'), { retryAt: Number(res.headers.get('x-ratelimit-reset')) * 1000 });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (!Array.isArray(body)) throw new Error('unexpected body');
      cachedReleases = body;
      etag = res.headers.get('etag');
      return body;
    } finally { clearTimeout(kill); }
  }

  let limitedUntil = 0;
  async function runCheck(manual) {
    if (limitedUntil > now()) return { status: 'rate-limited', retryAt: limitedUntil };
    try {
      const releases = await fetchReleases();
      const state = readState();
      writeState({ updateLastCheck: now() });
      const candidate = pickCandidate(releases, assetPattern);
      if (!candidate) return { status: 'up-to-date' };
      const d = decide({ installedVersion: version, installedSha256: state.updateInstalledSha256 || null, installedUpdatedAt: state.updateInstalledAt || null, ignored: state.updateIgnored || null, candidate, manual });
      if (d.action === 'baseline') { writeState({ updateInstalledSha256: candidate.asset.sha256, updateInstalledAt: candidate.updatedAt || null }); return { status: 'up-to-date' }; }
      if (d.action === 'none') {
        if (d.reason === 'up-to-date' && candidate.updatedAt && state.updateInstalledAt !== candidate.updatedAt) writeState({ updateInstalledAt: candidate.updatedAt });
        return { status: 'up-to-date' };
      }
      if (!manual) {
        const key = `${candidate.version}:${candidate.asset.sha256}`;
        if (!prompted.has(key)) { prompted.add(key); try { onPrompt(candidate); } catch { /* host problem, not ours */ } }
      }
      return { status: 'available', candidate };
    } catch (e) {
      if (e && e.retryAt) { limitedUntil = e.retryAt; return { status: 'rate-limited', retryAt: e.retryAt }; }
      return { status: 'error' };
    }
  }

  function checkNow(manual = false) {
    if (!inflight) inflight = runCheck(manual).finally(() => { inflight = null; });
    return inflight;
  }

  function schedule(delay) {
    if (stopped) return;
    timer = setTimeout(async () => {
      if (readState().updateChecks) await checkNow(false);
      schedule(nextDelayMs(random));
    }, delay);
    if (timer.unref) timer.unref();
  }

  function start() {
    if (!stopped || !readState().updateChecks) return;
    stopped = false;
    schedule(firstDelayMs);
  }

  function stop() { stopped = true; clearTimeout(timer); }

  async function download(candidate, onProgress) {
    if (!candidate.asset.sha256) throw codeError('NO_DIGEST');
    fs.mkdirSync(tempDir, { recursive: true });
    const file = path.join(tempDir, path.basename(candidate.asset.name));
    const ctl = new AbortController();
    const kill = setTimeout(() => ctl.abort(), apiTimeoutMs);
    const out = fs.createWriteStream(file);
    try {
      const res = await fetchImpl(candidate.asset.url, { headers: { 'User-Agent': 'MeshCrowd-Updater' }, signal: ctl.signal });
      clearTimeout(kill);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const hash = crypto.createHash('sha256');
      const it = res.body[Symbol.asyncIterator]();
      let got = 0;
      for (;;) {
        let stallTimer;
        const stalled = new Promise((_, rej) => { stallTimer = setTimeout(() => rej(codeError('STALLED')), stallMs); });
        let step;
        try { step = await Promise.race([it.next(), stalled]); } finally { clearTimeout(stallTimer); }
        if (step.done) break;
        hash.update(step.value);
        if (!out.write(step.value)) await new Promise((r) => out.once('drain', r));
        got += step.value.length;
        if (onProgress) onProgress(candidate.asset.size ? got / candidate.asset.size : 0);
      }
      await new Promise((res2, rej) => out.end((e) => (e ? rej(e) : res2())));
      if (hash.digest('hex') !== candidate.asset.sha256) throw codeError('HASH_MISMATCH');
      return file;
    } catch (err) {
      clearTimeout(kill);
      out.destroy();
      try { fs.unlinkSync(file); } catch { /* already gone */ }
      throw err;
    }
  }

  return { start, stop, checkNow, download };
}

module.exports = { createUpdateService };
