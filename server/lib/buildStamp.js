'use strict';

// Changes whenever a served file does. The phone's service worker asks for it once per start instead of
// re-checking every file; nightly builds keep their version number, so the version alone would not do.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
let stamp = null;
let at = 0;

function buildStamp() {
  if (stamp && Date.now() - at < 30_000) return stamp;
  const web = path.join(ROOT, 'web');
  const hash = crypto.createHash('sha1');
  const files = fs.readdirSync(web, { recursive: true }).sort().map((f) => path.join(web, f));
  for (const file of [...files, path.join(ROOT, 'package-lock.json')]) {
    const info = fs.statSync(file, { throwIfNoEntry: false });
    if (info?.isFile()) hash.update(`${path.relative(ROOT, file)}:${info.size}:${info.mtimeMs};`);
  }
  stamp = hash.digest('hex').slice(0, 16);
  at = Date.now();
  return stamp;
}

module.exports = { buildStamp };
