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
const hub = require('../socket/hub');

const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(name, `${name}@t.local`, 'h', name).lastInsertRowid);
const join = (uid) => db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(w.sid, uid);
const leave = (uid) => {
  db.prepare('DELETE FROM server_members WHERE server_id = ? AND user_id = ?').run(w.sid, uid);
  hub.broadcastToServer(w.sid, { type: 'member_leave', serverId: w.sid, userId: uid });
};
const post = (cid) => Number(db.prepare("INSERT INTO messages (scope_type, scope_id, author_id, content) VALUES ('channel', ?, ?, 'hi')").run(cid, w.owner).lastInsertRowid);
const channelRow = (id) => db.prepare('SELECT * FROM channels WHERE id = ?').get(id);

let w; let server; let base;
test.before(async () => {
  const owner = mkUser('owner');
  const sid = Number(db.prepare('INSERT INTO servers (name, owner_id, invite_code) VALUES (?, ?, ?)').run('Srv', owner, 'inv-seen').lastInsertRowid);
  w = { sid, owner };
  join(owner);
  db.prepare('INSERT INTO roles (server_id, name, permissions, position, is_default) VALUES (?, ?, ?, 0, 1)').run(sid, '@everyone', PERMISSIONS.VIEW_CHANNEL | PERMISSIONS.SEND_MESSAGES);
  w.members = ['a', 'b', 'c', 'd', 'e'].map(mkUser);
  w.members.forEach(join);
  const manager = w.members[0];
  const role = Number(db.prepare('INSERT INTO roles (server_id, name, permissions, position) VALUES (?, ?, ?, 1)').run(sid, 'mgr', PERMISSIONS.MANAGE_CHANNELS).lastInsertRowid);
  db.prepare('INSERT INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)').run(sid, manager, role);

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = 0; req.session = { userId: uid }; }
    next();
  });
  app.use('/api/servers', require('../routes/servers'));
  app.use('/api/read-state', require('../routes/readState'));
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
const create = (uid, body) => call('POST', `/api/servers/${w.sid}/channels`, uid, body);
const setLimit = (cid, uid, limit) => call('PUT', `/api/servers/${w.sid}/channels/${cid}/seen`, uid, { limit });
const read = (cid, uid, messageId) => call('PUT', `/api/read-state/channel/${cid}`, uid, { messageId });
const seen = async (cid) => (await call('GET', `/api/read-state/seen/${cid}`, w.owner)).data;
const ids = (data) => data.readers.map((r) => r.userId).sort((a, b) => a - b);

test('off by default; only the creator or the owner may change it', async () => {
  const ch = (await create(w.owner, { name: 'plain' })).data.channel;
  assert.equal(ch.seen_limit, 0);
  assert.equal((await seen(ch.id)).since, null);
  assert.equal((await setLimit(ch.id, w.members[0], 10)).status, 403);
  assert.equal((await setLimit(ch.id, w.owner, 7)).status, 400);
  assert.equal((await setLimit(ch.id, w.owner, 10)).status, 200);
  const own = (await create(w.members[0], { name: 'mine', seenLimit: 10 })).data.channel;
  assert.equal(own.created_by, w.members[0]);
  assert.equal((await setLimit(own.id, w.members[0], 0)).status, 200);
  assert.equal(channelRow(own.id).seen_since_id, null);
});

test('over the limit it is off, and back on from that point only', async () => {
  const ch = (await create(w.owner, { name: 'small' })).data.channel;
  const before = post(ch.id);
  await setLimit(ch.id, w.owner, 5);
  assert.equal((await seen(ch.id)).since, null, 'six members, limit five');

  const whileOff = post(ch.id);
  leave(w.members[4]);
  assert.equal(channelRow(ch.id).seen_since_id, whileOff);
  const after = post(ch.id);
  await read(ch.id, w.members[1], after);
  const data = await seen(ch.id);
  assert.ok(before <= data.since && whileOff <= data.since && after > data.since);
  assert.deepEqual(ids(data), [w.members[1]]);

  join(w.members[4]);
  hub.broadcastToServer(w.sid, { type: 'member_join', serverId: w.sid });
  assert.equal(channelRow(ch.id).seen_since_id, null);
});

test('an invisible reader is not listed until reading again while visible', async () => {
  const ch = (await create(w.owner, { name: 'quiet', seenLimit: 10 })).data.channel;
  const id = post(ch.id);
  const lurker = w.members[2];
  db.prepare("UPDATE users SET status = 'invisible' WHERE id = ?").run(lurker);
  await read(ch.id, lurker, id);
  assert.deepEqual(ids(await seen(ch.id)), []);
  db.prepare("UPDATE users SET status = 'online' WHERE id = ?").run(lurker);
  assert.deepEqual(ids(await seen(ch.id)), []);
  await read(ch.id, lurker, id);
  assert.deepEqual(ids(await seen(ch.id)), [lurker]);
});
