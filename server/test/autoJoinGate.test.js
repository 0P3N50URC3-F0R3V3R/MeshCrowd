'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const express = require('express');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-test-'));
process.env.DISMESH_DATA_DIR = tmpDir;

const { db } = require('../db');
const { SITE_PERMISSIONS: S } = require('../lib/permissions');

const makeUser = (n) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)')
  .run(n, `${n}@t.local`, 'h', n).lastInsertRowid);
const autoJoinOf = (id) => db.prepare('SELECT auto_join FROM servers WHERE id = ?').get(id).auto_join;

let server; let base;

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.headers['x-uid']));
    req.sitePermissions = Number(req.headers['x-perms'] || 0);
    next();
  });
  app.use('/api/servers', require('../routes/servers'));
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => { server.close(); db.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

async function call(method, url, uid, perms, json) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', 'x-uid': String(uid), 'x-perms': String(perms) },
    body: JSON.stringify(json),
  });
  return { status: res.status, data: await res.json() };
}

const create = (uid, perms, extra = {}) => call('POST', '/api/servers', uid, perms, { name: 'S', visibility: 'public', ...extra });

test('creating an auto-join server needs the MANAGE_ANY_SERVER site permission', async () => {
  const uid = makeUser('aj_create');
  const count = () => db.prepare('SELECT COUNT(*) AS c FROM servers').get().c;
  const before = count();
  for (const perms of [0, S.VIEW_ADMIN_PANEL | S.MANAGE_USERS]) {
    assert.equal((await create(uid, perms, { autoJoin: true })).status, 403);
  }
  assert.equal(count(), before);
  assert.equal((await create(uid, 0, { autoJoin: false })).status, 201);
  for (const perms of [S.MANAGE_ANY_SERVER, S.SITE_ADMINISTRATOR]) {
    const r = await create(uid, perms, { autoJoin: true });
    assert.equal(r.status, 201);
    assert.equal(r.data.server.auto_join, 1);
  }
});

test('a server owner without the site permission cannot turn auto-join on, and nothing else is saved', async () => {
  const uid = makeUser('aj_patch');
  const id = (await create(uid, 0)).data.server.id;
  const r = await call('PATCH', `/api/servers/${id}`, uid, 0, { name: 'Renamed', autoJoin: true });
  assert.equal(r.status, 403);
  assert.equal(autoJoinOf(id), 0);
  assert.equal(db.prepare('SELECT name FROM servers WHERE id = ?').get(id).name, 'S');
  assert.equal((await call('PATCH', `/api/servers/${id}`, uid, 0, { name: 'Renamed', autoJoin: false })).status, 200);
  assert.equal((await call('PATCH', `/api/servers/${id}`, uid, S.MANAGE_ANY_SERVER, { autoJoin: true })).status, 200);
  assert.equal(autoJoinOf(id), 1);
});

test('a manager without the site permission keeps an existing auto-join on save, and may turn it off', async () => {
  const uid = makeUser('aj_keep');
  const id = (await create(uid, S.MANAGE_ANY_SERVER, { autoJoin: true })).data.server.id;
  assert.equal((await call('PATCH', `/api/servers/${id}`, uid, 0, { description: 'a' })).status, 200);
  assert.equal(autoJoinOf(id), 1);
  assert.equal((await call('PATCH', `/api/servers/${id}`, uid, 0, { autoJoin: true })).status, 200);
  assert.equal(autoJoinOf(id), 1);
  assert.equal((await call('PATCH', `/api/servers/${id}`, uid, 0, { autoJoin: false })).status, 200);
  assert.equal(autoJoinOf(id), 0);
});
