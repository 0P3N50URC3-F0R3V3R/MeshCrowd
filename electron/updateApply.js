'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function buildUpdaterArgs({ pid, zip, target, exeName, configPath, sha256 }) {
  return ['--pid', String(pid), '--zip', zip, '--target', target, '--restart', exeName, '--keep', 'data',
    '--set-config', configPath, '--set-key', 'updateInstalledSha256', '--set-value', sha256];
}

// The updater replaces the files it is started from, so it runs from a temp copy.
function launchUpdater({ spawnImpl, updaterSrc, tempDir, args }) {
  fs.mkdirSync(tempDir, { recursive: true });
  const copy = path.join(tempDir, `updater-${crypto.randomBytes(4).toString('hex')}.exe`);
  fs.copyFileSync(updaterSrc, copy);
  const child = spawnImpl(copy, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return copy;
}

module.exports = { buildUpdaterArgs, launchUpdater };
