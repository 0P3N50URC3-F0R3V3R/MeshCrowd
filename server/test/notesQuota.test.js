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
const { PERMISSIONS } = require('../lib/permissions');
const quota = require('../lib/noteQuota');
const { noteFilePath } = require('../lib/noteFiles');

const MB = 1024 * 1024;
let n = 0;
const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(`${name}${++n}`, `${name}${n}@t.local`, 'h', name).lastInsertRowid);
const mkServer = (owner) => {
  const id = Number(db.prepare('INSERT INTO servers (name, owner_id, invite_code) VALUES (?, ?, ?)').run(`Srv${++n}`, owner, `i${Math.random().toString(36).slice(2, 10)}`).lastInsertRowid);
  db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(id, owner);
  db.prepare('INSERT INTO roles (server_id, name, permissions, position, is_default) VALUES (?, ?, ?, 0, 1)').run(id, '@everyone', PERMISSIONS.VIEW_CHANNEL | PERMISSIONS.SEND_MESSAGES);
  return id;
};
const mkNotes = (sid) => Number(db.prepare('INSERT INTO channels (server_id, name, type) VALUES (?, ?, ?)').run(sid, 'my-notes', 'notes').lastInsertRowid);
const setQuota = (uid, mb) => db.prepare('UPDATE users SET notes_quota_mb = ? WHERE id = ?').run(mb, uid);

let server; let base;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = Number(req.headers['x-site-perms']) || 0; }
    next();
  });
  app.use('/api/servers/:id/channels/:channelId/notes', require('../routes/notes'));
  app.use('/api/notes-storage', require('../routes/noteStorage'));
  app.use('/api/admin', require('../routes/admin'));
  app.use(require('../middleware/errorHandler').errorHandler);
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  server.close(); db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function call(uid, method, url, body, headers = {}) {
  const raw = Buffer.isBuffer(body);
  const res = await fetch(base + url, {
    method,
    headers: { 'x-uid': String(uid), ...(body ? { 'content-type': raw ? 'application/octet-stream' : 'application/json' } : {}), ...headers },
    body: body ? (raw ? body : JSON.stringify(body)) : undefined,
  });
  return { status: res.status, data: await res.json() };
}
const notesUrl = (w, i) => `/api/servers/${w.servers[i]}/channels/${w.channels[i]}/notes`;
const upload = (w, i, size) => call(w.user, 'POST', `${notesUrl(w, i)}/files`, Buffer.alloc(size, 7));
const note = (chars) => ({ nonce: 'AAAAAAAAAAAAAAAA', ciphertext: 'A'.repeat(chars) });

function world() {
  const user = mkUser('u');
  const servers = [mkServer(user), mkServer(user)];
  return { user, servers, channels: servers.map(mkNotes) };
}

test('default quota is 2 GB and a per-user override replaces it', () => {
  const w = world();
  assert.equal(quota.limitBytes(w.user), 2048 * MB);
  setQuota(w.user, 5);
  assert.equal(quota.limitBytes(w.user), 5 * MB);
  setQuota(w.user, 0);
  assert.equal(quota.limitBytes(w.user), 0);
});

test('files in all notes channels share one quota', async () => {
  const w = world();
  setQuota(w.user, 1);
  assert.equal((await upload(w, 0, 600 * 1024)).status, 201);
  const r = await upload(w, 1, 600 * 1024);
  assert.equal(r.status, 413);
  assert.equal(r.data.error, 'storage limit reached');
  assert.equal((await upload(w, 1, 300 * 1024)).status, 201);
});

test('note text counts, and over quota only edits that do not grow are accepted', async () => {
  const w = world();
  const made = await call(w.user, 'POST', notesUrl(w, 0), note(1000));
  assert.equal(made.status, 201);
  assert.equal(quota.usedBytes(w.user), 1016);
  setQuota(w.user, 0);
  assert.equal((await call(w.user, 'POST', notesUrl(w, 1), note(100))).status, 413);
  const url = `${notesUrl(w, 0)}/${made.data.note.id}`;
  assert.equal((await call(w.user, 'PATCH', url, note(1001))).status, 413);
  assert.equal((await call(w.user, 'PATCH', url, note(500))).status, 200);
  assert.equal(quota.usedBytes(w.user), 516);
});

test('an edit may grow the text when it releases at least as many file bytes', async () => {
  const w = world();
  const up = await upload(w, 0, 5000);
  const made = await call(w.user, 'POST', notesUrl(w, 0), { ...note(100), fileIds: [up.data.file.id] });
  setQuota(w.user, 0);
  const r = await call(w.user, 'PATCH', `${notesUrl(w, 0)}/${made.data.note.id}`, { ...note(200), fileIds: [] });
  assert.equal(r.status, 200);
});

test('usage lists every channel, including servers the user has left, and can purge them', async () => {
  const w = world();
  await upload(w, 0, 1000);
  await call(w.user, 'POST', notesUrl(w, 1), note(100));
  const file = db.prepare('SELECT * FROM note_files WHERE user_id = ?').get(w.user);
  db.prepare('DELETE FROM server_members WHERE server_id = ? AND user_id = ?').run(w.servers[0], w.user);

  const r = await call(w.user, 'GET', '/api/notes-storage');
  assert.equal(r.status, 200);
  assert.equal(r.data.used, 1116);
  assert.equal(r.data.limit, 2048 * MB);
  assert.deepEqual(r.data.channels.map((c) => [c.channelId, c.bytes, c.notes, c.member]), [[w.channels[0], 1000, 0, false], [w.channels[1], 116, 1, true]]);
  assert.equal(JSON.stringify(r.data).includes('AAAA'), false);

  const del = await call(w.user, 'DELETE', `/api/notes-storage/${w.channels[0]}`);
  assert.equal(del.status, 200);
  assert.equal(del.data.used, 116);
  assert.equal(fs.existsSync(noteFilePath(file.channel_id, file.file_name)), false);
});

test('purging only touches the caller\'s own data', async () => {
  const w = world();
  const other = mkUser('other');
  db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(w.servers[0], other);
  await call(w.user, 'POST', notesUrl(w, 0), note(100));
  await call(other, 'POST', notesUrl(w, 0), note(100));
  await call(other, 'DELETE', `/api/notes-storage/${w.channels[0]}`);
  assert.equal(quota.usedBytes(w.user), 116);
  assert.equal(quota.usedBytes(other), 0);
});

test('admin sees usage and sets or clears a user quota', async () => {
  const { SITE_PERMISSIONS } = require('../lib/permissions');
  const w = world();
  const admin = mkUser('admin');
  const perms = { 'x-site-perms': String(SITE_PERMISSIONS.SITE_ADMINISTRATOR) };
  await call(w.user, 'POST', notesUrl(w, 0), note(100));
  const find = async () => (await call(admin, 'GET', '/api/admin/users', null, perms)).data;

  assert.equal((await call(admin, 'PATCH', `/api/admin/users/${w.user}`, { notesQuotaMb: 10 }, perms)).status, 200);
  let list = await find();
  assert.equal(list.notesQuotaDefaultMb, 2048);
  let row = list.users.find((u) => u.id === w.user);
  assert.equal(row.notesQuotaMb, 10);
  assert.equal(row.notesUsedBytes, 116);

  for (const bad of [-1, 1.5, 'x', 2 ** 31]) {
    assert.equal((await call(admin, 'PATCH', `/api/admin/users/${w.user}`, { notesQuotaMb: bad }, perms)).status, 400, String(bad));
  }
  await call(admin, 'PATCH', `/api/admin/users/${w.user}`, { notesQuotaMb: null }, perms);
  row = (await find()).users.find((u) => u.id === w.user);
  assert.equal(row.notesQuotaMb, null);
});
