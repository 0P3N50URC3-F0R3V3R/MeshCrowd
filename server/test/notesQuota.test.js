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
const quota = require('../lib/noteQuota');
const { noteFilePath, sweepNoteFiles } = require('../lib/noteFiles');
const appConfig = require('../lib/config');

const MB = 1024 * 1024;
let n = 0;
const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(`${name}${++n}`, `${name}${n}@t.local`, 'h', name).lastInsertRowid);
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
  app.use('/api/notes', require('../routes/notes'));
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
const upload = (user, size) => call(user, 'POST', '/api/notes/files', Buffer.alloc(size, 7));
const note = (chars) => ({ nonce: 'AAAAAAAAAAAAAAAA', ciphertext: 'A'.repeat(chars) });
const world = () => ({ user: mkUser('u') });
const admins = () => ({ 'x-site-perms': String(require('../lib/permissions').SITE_PERMISSIONS.SITE_ADMINISTRATOR) });

test('default quota is 2 GB and a per-user override replaces it', () => {
  const w = world();
  assert.equal(quota.limitBytes(w.user), 2048 * MB);
  setQuota(w.user, 5);
  assert.equal(quota.limitBytes(w.user), 5 * MB);
  setQuota(w.user, 0);
  assert.equal(quota.limitBytes(w.user), 0);
});

test('all files of a user share one quota', async () => {
  const w = world();
  setQuota(w.user, 1);
  assert.equal((await upload(w.user, 600 * 1024)).status, 201);
  const r = await upload(w.user, 600 * 1024);
  assert.equal(r.status, 413);
  assert.equal(r.data.error, 'storage limit reached');
  assert.equal((await upload(w.user, 300 * 1024)).status, 201);
});

test('note text counts, and over quota only edits that do not grow are accepted', async () => {
  const w = world();
  const made = await call(w.user, 'POST', '/api/notes', note(1000));
  assert.equal(made.status, 201);
  assert.deepEqual([made.data.note.serverId, made.data.note.channelId], [0, 0]);
  assert.equal(quota.usedBytes(w.user), 1016);
  setQuota(w.user, 0);
  assert.equal((await call(w.user, 'POST', '/api/notes', note(100))).status, 413);
  const url = `/api/notes/${made.data.note.id}`;
  assert.equal((await call(w.user, 'PATCH', url, note(1001))).status, 413);
  assert.equal((await call(w.user, 'PATCH', url, note(500))).status, 200);
  assert.equal(quota.usedBytes(w.user), 516);
});

test('an edit may grow the text when it releases at least as many file bytes', async () => {
  const w = world();
  const up = await upload(w.user, 5000);
  const made = await call(w.user, 'POST', '/api/notes', { ...note(100), fileIds: [up.data.file.id] });
  setQuota(w.user, 0);
  const r = await call(w.user, 'PATCH', `/api/notes/${made.data.note.id}`, { ...note(200), fileIds: [] });
  assert.equal(r.status, 200);
});

test('notes, files and "delete all" only ever touch the caller\'s own data', async () => {
  const w = world();
  const other = mkUser('other');
  const up = await upload(w.user, 1000);
  const made = await call(w.user, 'POST', '/api/notes', note(100));
  await call(other, 'POST', '/api/notes', note(100));

  assert.equal((await call(other, 'PATCH', `/api/notes/${made.data.note.id}`, note(10))).status, 404);
  assert.equal((await call(other, 'DELETE', `/api/notes/${made.data.note.id}`)).status, 404);
  assert.equal((await call(other, 'POST', '/api/notes', { ...note(10), fileIds: [up.data.file.id] })).status, 400);
  assert.equal((await call(other, 'GET', '/api/notes')).data.notes.length, 1);

  const del = await call(other, 'DELETE', '/api/notes/storage');
  assert.equal(del.data.used, 0);
  assert.equal(quota.usedBytes(w.user), 1116);
});

test('turning Notes off blocks the API and keeps the data', async () => {
  const w = world();
  const admin = mkUser('admin');
  await call(w.user, 'POST', '/api/notes', note(100));
  assert.equal((await call(admin, 'PATCH', '/api/admin/settings', { notesEnabled: false }, admins())).data.notesEnabled, false);
  assert.equal((await call(w.user, 'GET', '/api/notes')).status, 403);
  assert.equal((await call(w.user, 'DELETE', '/api/notes/storage')).status, 403);
  assert.equal(quota.usedBytes(w.user), 116);
  appConfig.save({ notesEnabled: true });
  assert.equal((await call(w.user, 'GET', '/api/notes')).data.notes.length, 1);
});

test('session lifetime must be a whole number of days from 0 to 3650', async () => {
  const admin = mkUser('admin');
  const siteSettings = require('../lib/siteSettings');
  for (const bad of [-5, 1.5, 4000, 'abc', 1e12]) {
    assert.equal((await call(admin, 'PATCH', '/api/admin/settings', { sessionTtlDays: bad }, admins())).status, 400, String(bad));
  }
  assert.equal((await call(admin, 'PATCH', '/api/admin/settings', { sessionTtlDays: 45 }, admins())).data.sessionTtlDays, 45);
  assert.equal((await call(admin, 'PATCH', '/api/admin/settings', { sessionTtlDays: 0 }, admins())).data.sessionTtlDays, 0);
  assert.equal(siteSettings.getSessionTtlDays(), 0);
});

test('only a site administrator can delete a user\'s notes, files included', async () => {
  const w = world();
  const admin = mkUser('admin');
  const up = await upload(w.user, 1000);
  await call(w.user, 'POST', '/api/notes', { ...note(100), fileIds: [up.data.file.id] });
  const file = db.prepare('SELECT * FROM note_files WHERE user_id = ?').get(w.user);
  const { SITE_PERMISSIONS } = require('../lib/permissions');
  const staff = { 'x-site-perms': String(SITE_PERMISSIONS.VIEW_ADMIN_PANEL | SITE_PERMISSIONS.MANAGE_USERS) };
  assert.equal((await call(admin, 'DELETE', `/api/admin/users/${w.user}/notes`, null, staff)).status, 403);
  const r = await call(admin, 'DELETE', `/api/admin/users/${w.user}/notes`, null, admins());
  assert.equal(r.data.deleted, 1);
  assert.equal(quota.usedBytes(w.user), 0);
  assert.equal(fs.existsSync(noteFilePath(file.channel_id, file.file_name)), false);
});

test('deleting a user takes their notes and files with them', async () => {
  const w = world();
  const up = await upload(w.user, 1000);
  await call(w.user, 'POST', '/api/notes', { ...note(100), fileIds: [up.data.file.id] });
  const file = db.prepare('SELECT * FROM note_files WHERE user_id = ?').get(w.user);
  db.prepare('DELETE FROM users WHERE id = ?').run(w.user);
  sweepNoteFiles();
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM note_entries WHERE user_id = ?').get(w.user).c, 0);
  assert.equal(fs.existsSync(noteFilePath(file.channel_id, file.file_name)), false);
});

test('admin sees usage and sets or clears a user quota', async () => {
  const { SITE_PERMISSIONS } = require('../lib/permissions');
  const w = world();
  const admin = mkUser('admin');
  const perms = { 'x-site-perms': String(SITE_PERMISSIONS.SITE_ADMINISTRATOR) };
  await call(w.user, 'POST', '/api/notes', note(100));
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
