'use strict';

// Pure update logic: no network, no files. Shared test vectors in scripts/updater-vectors.json
// keep the C# and Kotlin copies of this in step.

const TAG = /^v?(\d+)\.(\d+)(?:-([0-9A-Za-z][0-9A-Za-z.-]*))?$/;

function parseTag(tag) {
  const m = TAG.exec(String(tag || ''));
  return m ? { major: Number(m[1]), minor: Number(m[2]), pre: m[3] || null } : null;
}

function compareVersions(a, b) {
  const x = parseTag(a);
  const y = parseTag(b);
  if (!x || !y) throw new Error('unparseable version');
  if (x.major !== y.major) return x.major < y.major ? -1 : 1;
  if (x.minor !== y.minor) return x.minor < y.minor ? -1 : 1;
  if (x.pre === y.pre) return 0;
  if (x.pre === null) return 1;
  if (y.pre === null) return -1;
  return x.pre < y.pre ? -1 : 1;
}

function sha256Of(digest) {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(String(digest || ''));
  return m ? m[1].toLowerCase() : null;
}

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;

function pickCandidate(releases, assetPattern) {
  let best = null;
  for (const r of Array.isArray(releases) ? releases : []) {
    if (!r || r.draft || !parseTag(r.tag_name)) continue;
    const asset = (r.assets || []).find((a) => a && assetPattern.test(a.name));
    if (!asset) continue;
    const version = String(r.tag_name).replace(/^v/, '');
    if (best && compareVersions(version, best.version) <= 0) continue;
    best = {
      version,
      tag: r.tag_name,
      prerelease: !!r.prerelease,
      asset: { name: asset.name, url: asset.browser_download_url, size: asset.size, sha256: sha256Of(asset.digest) },
      pageUrl: r.html_url,
      ...(ISO.test(asset.updated_at || '') ? { updatedAt: asset.updated_at } : {}),
    };
  }
  return best;
}

// GitHub's own asset timestamps (UTC, fixed format, so they compare as strings): never the local clock.
function decide({ installedVersion, installedSha256, installedUpdatedAt, ignored, candidate, manual }) {
  const cmp = compareVersions(candidate.version, installedVersion);
  if (cmp < 0) return { action: 'none', reason: 'older' };
  if (cmp === 0) {
    if (!candidate.asset.sha256) return { action: 'none', reason: 'no-digest' };
    if (!installedSha256) return { action: 'baseline', reason: 'first-run' };
    if (installedSha256 === candidate.asset.sha256) return { action: 'none', reason: 'up-to-date' };
    if (ISO.test(candidate.updatedAt || '') && ISO.test(installedUpdatedAt || '') && candidate.updatedAt <= installedUpdatedAt) return { action: 'none', reason: 'not-newer' };
  }
  if (!manual && ignored && ignored.version === candidate.version && ignored.sha256 === candidate.asset.sha256) {
    return { action: 'none', reason: 'ignored' };
  }
  return { action: 'prompt', reason: cmp > 0 ? 'newer' : 'rebuilt' };
}

const HOUR = 3600000;
function nextDelayMs(random) { return Math.round(2 * HOUR + random() * HOUR); }

module.exports = { parseTag, compareVersions, pickCandidate, decide, nextDelayMs };
