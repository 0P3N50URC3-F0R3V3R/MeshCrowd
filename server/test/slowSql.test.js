'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { DatabaseSync } = require('node:sqlite');
const { watch } = require('../lib/slowSql');

test('slow statements are reported with their SQL and without their parameters', () => {
  const db = new DatabaseSync(':memory:');
  const seen = [];
  watch(db, (sql) => seen.push(sql), -1);
  db.exec('CREATE TABLE t (v TEXT)');
  assert.strictEqual(db.prepare('INSERT INTO t (v)\n  VALUES (?)').run('secret').changes, 1);
  assert.strictEqual(db.prepare('SELECT v FROM t').get().v, 'secret');
  assert.deepStrictEqual(seen, ['CREATE TABLE t (v TEXT)', 'INSERT INTO t (v) VALUES (?)', 'SELECT v FROM t']);
});
