'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildUpdaterArgs, launchUpdater } = require('./updateApply');

test('buildUpdaterArgs lists every option the updater needs', () => {
  assert.deepEqual(
    buildUpdaterArgs({ pid: 42, zip: 'C:\t\a.zip', target: 'C:\app', exeName: 'MeshCrowd.exe', configPath: 'C:\app\data\c.json', sha256: 'ab'.repeat(32) }),
    ['--pid', '42', '--zip', 'C:\t\a.zip', '--target', 'C:\app', '--restart', 'MeshCrowd.exe', '--keep', 'data',
      '--set-config', 'C:\app\data\c.json', '--set-key', 'updateInstalledSha256', '--set-value', 'ab'.repeat(32)],
  );
});

test('launchUpdater runs a temp copy of the updater, detached', () => {
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'src-'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tmp-'));
  fs.writeFileSync(path.join(src, 'updater.exe'), 'EXE');
  let call = null;
  const child = { unrefCalled: false, unref() { this.unrefCalled = true; } };
  launchUpdater({ spawnImpl: (cmd, args, opts) => { call = { cmd, args, opts }; return child; }, updaterSrc: path.join(src, 'updater.exe'), tempDir: tmp, args: ['--pid', '1'] });
  assert.notEqual(path.dirname(call.cmd), src);
  assert.equal(path.dirname(call.cmd), tmp);
  assert.equal(fs.readFileSync(call.cmd, 'utf8'), 'EXE');
  assert.deepEqual(call.args, ['--pid', '1']);
  assert.equal(call.opts.detached, true);
  assert.equal(child.unrefCalled, true);
});
