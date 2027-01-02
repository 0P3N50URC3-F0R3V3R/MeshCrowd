'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-checkpoint-'));
process.env.DISMESH_DATA_DIR = dir;
const { db, DB_PATH, inTransaction } = require('../db');
const checkpointer = require('../lib/checkpointer');

test('the worker checkpoints the WAL into the database file without committing anything', async () => {
  db.exec('PRAGMA wal_autocheckpoint = 0');
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const before = fs.statSync(DB_PATH).size;
  db.exec('CREATE TABLE bulk (t TEXT)');
  const insert = db.prepare('INSERT INTO bulk (t) VALUES (?)');
  for (let i = 0; i < 200; i++) insert.run('x'.repeat(1000));

  const version = () => db.prepare('PRAGMA data_version').get().data_version;
  const seen = version();
  const worker = checkpointer.start(DB_PATH, { intervalMs: 20 });
  const report = await new Promise((resolve) => worker.once('message', resolve));
  await checkpointer.stop();

  assert.strictEqual(report.error, undefined);
  assert.ok(report.ms >= 0);
  assert.ok(fs.statSync(DB_PATH).size > before + 200_000, 'rows reached the database file');
  // A changed data_version would mean the server's page cache was thrown away.
  assert.strictEqual(version(), seen);
});

test('a transaction that reads before writing is not broken by another connection', () => {
  const other = new DatabaseSync(DB_PATH);
  other.exec('PRAGMA busy_timeout = 0');
  db.exec('CREATE TABLE counter (n INTEGER)');
  inTransaction(() => {
    db.prepare('SELECT * FROM counter').all();
    assert.throws(() => other.exec('INSERT INTO counter VALUES (1)'), /locked|busy/i);
    db.exec('INSERT INTO counter VALUES (2)');
  });
  assert.deepStrictEqual(db.prepare('SELECT n FROM counter').all().map((r) => r.n), [2]);
  other.close();
});
