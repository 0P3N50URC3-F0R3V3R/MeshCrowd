'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-backup-thread-'));
process.env.DISMESH_DATA_DIR = dir;
const { db } = require('../db');
const backup = require('../lib/backup');

const backupsDir = path.join(dir, 'backups');

test.before(() => {
  for (const m of ['log', 'warn', 'error']) console[m] = () => {};
  fs.writeFileSync(path.join(dir, 'avatars', 'a.bin'), crypto.randomBytes(2 * 1024 * 1024));
});
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('a backup does its copying and compressing off the event loop', async (t) => {
  const deflate = t.mock.method(zlib, 'deflateRawSync');
  const prepare = t.mock.method(db, 'prepare');
  let turns = 0;
  let running = true;
  const spin = () => { if (running) { turns++; setImmediate(spin); } };
  spin();
  const made = await backup.createBackup();
  running = false;
  assert.equal(deflate.mock.callCount(), 0);
  assert.ok(!prepare.mock.calls.some((c) => /VACUUM/i.test(c.arguments[0])));
  assert.ok(turns > 10, `the event loop only turned ${turns} times`);
  assert.deepEqual(await backup.verifyBackup(made.name), { ok: true, problems: [] });
});

test('backups started together both succeed and leftovers of an interrupted one are removed', async () => {
  fs.writeFileSync(path.join(backupsDir, '.snapshot-0123456789ab.db'), 'left over');
  fs.writeFileSync(path.join(backupsDir, 'backup-20200101-000000-000-manual.zip.tmp'), 'left over');
  const both = await Promise.all([backup.createBackup(), backup.createBackup()]);
  assert.notEqual(both[0].name, both[1].name);
  for (const b of both) assert.equal((await backup.verifyBackup(b.name)).ok, true);
  assert.deepEqual(fs.readdirSync(backupsDir).filter((n) => !n.endsWith('.zip')), []);
});

test('idle() waits for the running backup', async () => {
  let done = false;
  backup.createBackup().then(() => { done = true; });
  await backup.idle();
  assert.equal(done, true);
});
