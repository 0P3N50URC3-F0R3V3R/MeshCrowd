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
const { PERMISSIONS, SITE_PERMISSIONS } = require('../lib/permissions');
const hub = require('../socket/hub');

hub.broadcastToChannel = () => {};
hub.broadcastToServer = () => {};

const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(name, `${name}@t.local`, 'h', name).lastInsertRowid);
const mkChannel = (sid, name, type) => Number(db.prepare('INSERT INTO channels (server_id, name, type) VALUES (?, ?, ?)').run(sid, name, type).lastInsertRowid);
const flagsOf = (id) => db.prepare('SELECT protect_flags FROM channels WHERE id = ?').get(id).protect_flags;

let w; let server; let base; const sitePerms = {};
test.before(async () => {
  const owner = mkUser('owner');
  const sid = Number(db.prepare('INSERT INTO servers (name, owner_id, invite_code) VALUES (?, ?, ?)').run('Srv', owner, 'inv-prot').lastInsertRowid);
  db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(sid, owner);
  db.prepare('INSERT INTO roles (server_id, name, permissions, position, is_default) VALUES (?, ?, ?, 0, 1)').run(sid, '@everyone', PERMISSIONS.VIEW_CHANNEL | PERMISSIONS.SEND_MESSAGES);
  const mk = (name, bits) => {
    const id = mkUser(name);
    db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(sid, id);
    if (bits) {
      const role = Number(db.prepare('INSERT INTO roles (server_id, name, permissions, position) VALUES (?, ?, ?, 1)').run(sid, `${name}role`, bits).lastInsertRowid);
      db.prepare('INSERT INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)').run(sid, id, role);
    }
    return id;
  };
  const admin = mk('admin', PERMISSIONS.ADMINISTRATOR);
  const manager = mk('manager', PERMISSIONS.MANAGE_CHANNELS);
  const instanceAdmin = mk('instanceadmin');
  sitePerms[instanceAdmin] = Object.values(SITE_PERMISSIONS).reduce((a, b) => a | b, 0);
  w = { sid, owner, admin, manager, instanceAdmin };

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = sitePerms[uid] || 0; req.session = { userId: uid }; }
    next();
  });
  app.use('/api/servers', require('../routes/servers'));
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  server.close(); db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const call = async (method, url, uid, json) => {
  const res = await fetch(base + url, { method, headers: { 'x-uid': String(uid), 'content-type': 'application/json' }, body: json === undefined ? undefined : JSON.stringify(json) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const protect = (cid, uid, flags) => call('PUT', `/api/servers/${w.sid}/channels/${cid}/protection`, uid, { flags });

test('owner sets flags', async () => {
  const ch = mkChannel(w.sid, 'a', 'public');
  const res = await protect(ch, w.owner, 129);
  assert.equal(res.status, 200);
  assert.equal(res.data.channel.protect_flags, 129);
  const detail = await call('GET', `/api/servers/${w.sid}`, w.owner);
  assert.equal(detail.data.channels.find((c) => c.id === ch).protect_flags, 129);
});

test('administrator, manage-channels and instance admin are refused', async () => {
  const ch = mkChannel(w.sid, 'b', 'public');
  for (const uid of [w.admin, w.manager, w.instanceAdmin]) assert.equal((await protect(ch, uid, 1)).status, 403);
  assert.equal(flagsOf(ch), 0);
});

test('downloadAll without download is cleared', async () => {
  const ch = mkChannel(w.sid, 'c', 'forum');
  await protect(ch, w.owner, 16);
  assert.equal(flagsOf(ch), 0);
  await protect(ch, w.owner, 24);
  assert.equal(flagsOf(ch), 24);
});

test('voice and stage are rejected, notes is allowed', async () => {
  for (const type of ['voice', 'stage']) assert.equal((await protect(mkChannel(w.sid, type, type), w.owner, 1)).status, 400);
  assert.equal((await protect(mkChannel(w.sid, 'n', 'notes'), w.owner, 1)).status, 200);
});

test('non-integer or out of range flags are rejected', async () => {
  const ch = mkChannel(w.sid, 'd', 'public');
  for (const bad of [-1, 256, 1.5, '3', null, undefined]) assert.equal((await protect(ch, w.owner, bad)).status, 400, String(bad));
});

test('PATCH channel ignores protection fields', async () => {
  const ch = mkChannel(w.sid, 'e', 'public');
  await protect(ch, w.owner, 4);
  const res = await call('PATCH', `/api/servers/${w.sid}/channels/${ch}`, w.manager, { topic: 't', protect_flags: 0, protectFlags: 0 });
  assert.equal(res.status, 200);
  assert.equal(flagsOf(ch), 4);
});

test('converting to voice clears flags', async () => {
  const ch = mkChannel(w.sid, 'f', 'public');
  await protect(ch, w.owner, 65);
  assert.equal((await call('PATCH', `/api/servers/${w.sid}/channels/${ch}`, w.owner, { type: 'voice' })).status, 200);
  assert.equal(flagsOf(ch), 0);
});

test('templates carry flags', async () => {
  const templates = require('../lib/serverTemplates');
  const ch = mkChannel(w.sid, 'templated', 'public');
  await protect(ch, w.owner, 72);
  const snap = templates.validateSnapshot(templates.buildSnapshot(w.sid));
  assert.equal(snap.channels.find((c) => c.name === 'templated').protectFlags, 72);
  const made = templates.createTemplate({ serverId: w.sid, userId: w.owner, name: 'tpl' });
  const copy = templates.instantiate({ id: w.owner }, made.code, { name: 'Copy' });
  assert.equal(db.prepare("SELECT protect_flags FROM channels WHERE server_id = ? AND name = 'templated'").get(copy.id).protect_flags, 72);
  const hostile = templates.validateSnapshot({ v: 1, rulesText: '', everyonePermissions: 0, roles: [], categories: [], channels: [{ name: 'v', type: 'voice', protectFlags: 9999 }] });
  assert.equal(hostile.channels[0].protectFlags, 0);
});

test('ownership change moves the right', async () => {
  const ch = mkChannel(w.sid, 'g', 'public');
  db.prepare('UPDATE servers SET owner_id = ? WHERE id = ?').run(w.admin, w.sid);
  try {
    assert.equal((await protect(ch, w.owner, 1)).status, 403);
    assert.equal((await protect(ch, w.admin, 1)).status, 200);
  } finally {
    db.prepare('UPDATE servers SET owner_id = ? WHERE id = ?').run(w.owner, w.sid);
  }
});
