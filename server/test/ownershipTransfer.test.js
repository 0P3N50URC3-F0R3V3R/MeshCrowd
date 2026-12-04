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

let n = 0;
const makeUser = () => {
  const name = `ot_${++n}`;
  return Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)')
    .run(name, `${name}@t.local`, 'h', name).lastInsertRowid);
};
const ownerOf = (sid) => db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(sid).owner_id;
const memberRow = (sid, uid) => db.prepare('SELECT * FROM server_members WHERE server_id = ? AND user_id = ?').get(sid, uid);
const join = (sid, uid) => db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(sid, uid);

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

async function call(method, url, uid, perms = 0, json = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', 'x-uid': String(uid), 'x-perms': String(perms) },
    body: method === 'GET' ? undefined : JSON.stringify(json),
  });
  return { status: res.status, data: await res.json() };
}

async function world() {
  const owner = makeUser();
  const member = makeUser();
  const sid = (await call('POST', '/api/servers', owner, 0, { name: 'S' })).data.server.id;
  join(sid, member);
  return { owner, member, sid };
}

const transfer = (w, caller, userId, perms = 0) => call('POST', `/api/servers/${w.sid}/transfer`, caller, perms, { userId });

test('owner transfers and the owner rights move', async () => {
  const w = await world();
  const r = await transfer(w, w.owner, w.member);
  assert.equal(r.status, 200);
  assert.equal(r.data.server.owner_id, w.member);
  assert.ok(memberRow(w.sid, w.owner));
  assert.equal((await call('DELETE', `/api/servers/${w.sid}`, w.owner)).status, 403);
  assert.equal((await call('POST', `/api/servers/${w.sid}/leave`, w.member)).status, 400);
  assert.equal((await call('POST', `/api/servers/${w.sid}/leave`, w.owner)).status, 200);
});

test('site staff get no override on a server they do not own', async () => {
  const w = await world();
  const staff = makeUser();
  for (const perms of [S.SITE_ADMINISTRATOR, S.MANAGE_ANY_SERVER]) {
    assert.equal((await transfer(w, staff, w.member, perms)).status, 403);
  }
  join(w.sid, staff);
  for (const perms of [S.SITE_ADMINISTRATOR, S.MANAGE_ANY_SERVER]) {
    const r = await transfer(w, staff, staff, perms);
    assert.equal(r.status, 403);
    assert.equal(r.data.error, 'only the owner can transfer this server');
  }
  assert.equal(ownerOf(w.sid), w.owner);
});

test('site staff can transfer a server they own', async () => {
  const w = await world();
  assert.equal((await transfer(w, w.owner, w.member, S.SITE_ADMINISTRATOR)).status, 200);
  assert.equal(ownerOf(w.sid), w.member);
});

test('bad targets are refused and nothing changes', async () => {
  const w = await world();
  const outsider = makeUser();
  const bot = makeUser();
  const remote = makeUser();
  const disabled = makeUser();
  const peer = Number(db.prepare("INSERT INTO federation_peers (domain, public_url, their_pubkey) VALUES ('p.test', 'https://p.test', 'k')").run().lastInsertRowid);
  db.prepare('UPDATE users SET is_bot = 1 WHERE id = ?').run(bot);
  db.prepare('UPDATE users SET home_instance_id = ? WHERE id = ?').run(peer, remote);
  db.prepare('UPDATE users SET is_disabled = 1 WHERE id = ?').run(disabled);
  for (const u of [bot, remote, disabled]) join(w.sid, u);
  const expect = async (userId, status, error) => {
    const r = await transfer(w, w.owner, userId);
    assert.deepEqual([r.status, r.data.error], [status, error]);
  };
  await expect(w.owner, 400, 'you already own this server');
  await expect(outsider, 404, 'user is not a member of this server');
  await expect(undefined, 404, 'user is not a member of this server');
  for (const u of [bot, remote, disabled]) await expect(u, 400, 'ownership cannot be transferred to this account');
  assert.equal(ownerOf(w.sid), w.owner);
});

test('the new owner is no longer timed out or restricted', async () => {
  const w = await world();
  db.prepare("UPDATE server_members SET timeout_until = '2099-01-01T00:00:00.000Z', restrictions = 5 WHERE server_id = ? AND user_id = ?").run(w.sid, w.member);
  assert.equal((await transfer(w, w.owner, w.member)).status, 200);
  assert.equal(memberRow(w.sid, w.member).timeout_until, null);
  assert.equal(memberRow(w.sid, w.member).restrictions, 0);
});

test('a transfer is written to the audit log', async () => {
  const w = await world();
  await transfer(w, w.owner, w.member);
  const rows = db.prepare("SELECT actor_id, target_id FROM audit_log WHERE server_id = ? AND action = 'ownership_transfer'").all(w.sid);
  assert.deepEqual(rows.map((r) => [r.actor_id, r.target_id]), [[w.owner, w.member]]);
});

test('the old owner loses channel protection', async () => {
  const w = await world();
  const channelId = db.prepare('SELECT id FROM channels WHERE server_id = ?').get(w.sid).id;
  await transfer(w, w.owner, w.member);
  const r = await call('PUT', `/api/servers/${w.sid}/channels/${channelId}/protection`, w.owner, 0, {});
  assert.deepEqual([r.status, r.data.error], [403, 'only the server owner can change channel protection']);
});

test('a Site cannot be transferred', async () => {
  const w = await world();
  db.prepare("UPDATE servers SET kind = 'site' WHERE id = ?").run(w.sid);
  assert.equal((await transfer(w, w.owner, w.member)).status, 404);
  assert.equal(ownerOf(w.sid), w.owner);
});

test('a transfer that fails halfway changes nothing', async () => {
  const w = await world();
  db.exec("CREATE TEMP TRIGGER ot_fail BEFORE UPDATE OF restrictions ON server_members BEGIN SELECT RAISE(ABORT, 'boom'); END");
  try {
    const res = await fetch(`${base}/api/servers/${w.sid}/transfer`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-uid': String(w.owner) }, body: JSON.stringify({ userId: w.member }),
    });
    assert.equal(res.status, 500);
  } finally { db.exec('DROP TRIGGER ot_fail'); }
  assert.equal(ownerOf(w.sid), w.owner);
});

test('the new owner is no longer force-muted in voice', async () => {
  const w = await world();
  const voice = require('../socket/voice');
  const channelId = Number(db.prepare("INSERT INTO channels (server_id, name, type, position) VALUES (?, 'v', 'voice', 9)").run(w.sid).lastInsertRowid);
  voice.join(channelId, w.member);
  voice.forceMute(channelId, w.member);
  assert.equal((await transfer(w, w.owner, w.member)).status, 200);
  assert.equal(voice.isForceMuted(channelId, w.member), false);
  voice.leave(channelId, w.member);
});

test('only the owner is told which members can receive ownership', async () => {
  const w = await world();
  const bot = makeUser();
  const disabled = makeUser();
  db.prepare('UPDATE users SET is_bot = 1 WHERE id = ?').run(bot);
  db.prepare('UPDATE users SET is_disabled = 1 WHERE id = ?').run(disabled);
  join(w.sid, bot); join(w.sid, disabled);
  const transferable = async (viewer) => (await call('GET', `/api/servers/${w.sid}`, viewer)).data.members
    .filter((m) => m.transferable).map((m) => m.user.id);
  assert.deepEqual(await transferable(w.owner), [w.member]);
  assert.deepEqual(await transferable(w.member), []);
});
