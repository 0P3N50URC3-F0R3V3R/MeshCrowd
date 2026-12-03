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

const { db, migrateSiteMembers, WEBHOOK_SYSTEM_USER_ID } = require('../db');
const hub = require('../socket/hub');
const siteFiles = require('../lib/siteFiles');
const { SITE_PERMISSIONS } = require('../lib/permissions');
const { canManageSites } = require('../lib/siteAuth');

const makeUser = (n) => db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)')
  .run(n, `${n}@t.local`, 'h', n).lastInsertRowid;

const STAFF = SITE_PERMISSIONS.MANAGE_ANY_SERVER;
let sent = [];
const realNotify = hub.notifyUserIds;
let server; let base;

test.before(async () => {
  hub.notifyUserIds = (ids, payload) => sent.push({ ids, payload });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = Number(req.headers['x-perms'] || 0); }
    next();
  });
  app.use('/api/sites', require('../routes/sites'));
  app.use('/api/servers', require('../routes/servers'));
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.beforeEach(() => { sent = []; });
test.after(() => { hub.notifyUserIds = realNotify; server.close(); db.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

async function call(method, url, { uid, perms = 0, json, raw } = {}) {
  const headers = {};
  if (uid) { headers['x-uid'] = String(uid); headers['x-perms'] = String(perms); }
  let body;
  if (json !== undefined && method !== 'GET') { headers['content-type'] = 'application/json'; body = JSON.stringify(json); }
  if (raw !== undefined) { headers['content-type'] = 'application/octet-stream'; body = raw; }
  const res = await fetch(base + url, { method, headers, body });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, data };
}

async function makeSite(staffId, name = 'Intranet') {
  const r = await call('POST', '/api/sites', { uid: staffId, perms: STAFF, json: { name } });
  assert.equal(r.status, 201);
  return r.data.server;
}

test('only site staff can create a Site; it is public, auto-join, kind site, with every user a member', async () => {
  const staff = makeUser('st_staff'); const plain = makeUser('st_plain');
  assert.equal((await call('POST', '/api/sites', { uid: plain, perms: 0, json: { name: 'X' } })).status, 403);
  assert.equal((await call('POST', '/api/sites', { json: { name: 'X' } })).status, 401);
  const s = await makeSite(staff);
  assert.equal(s.kind, 'site'); assert.equal(s.visibility, 'public'); assert.equal(s.auto_join, 1);
  const members = db.prepare('SELECT user_id FROM server_members WHERE server_id = ?').all(s.id).map((m) => m.user_id);
  assert.ok(members.includes(staff) && members.includes(plain));
  assert.ok(!members.includes(db.prepare("SELECT id FROM users WHERE username = '__webhook__'").get()?.id ?? -1));
  assert.ok(fs.existsSync(path.join(siteFiles.siteDir(s.id), 'index.php')));
  assert.equal(sent.at(-1).payload.type, 'server_update');
  assert.equal(canManageSites(staff), false); // no site role in DB: staff here come from the request header
});

test('an account disabled while a Site is created still gets it', async () => {
  const staff = makeUser('st_dis1'); const off = makeUser('st_dis2');
  db.prepare('UPDATE users SET is_disabled = 1 WHERE id = ?').run(off);
  const s = await makeSite(staff, 'For The Disabled Too');
  assert.ok(db.prepare('SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?').get(s.id, off));
});

test('the one-time backfill adds missing local people to Sites, not bots, remote users or chat servers', async () => {
  const staff = makeUser('st_bf1'); const missed = makeUser('st_bf2'); const bot = makeUser('st_bf3'); const remote = makeUser('st_bf4');
  const s = await makeSite(staff, 'Backfilled');
  const chat = db.prepare("INSERT INTO servers (name, owner_id, invite_code) VALUES ('Chat', ?, 'bf-chat')").run(staff).lastInsertRowid;
  db.prepare('UPDATE users SET is_bot = 1 WHERE id = ?').run(bot);
  const peer = db.prepare("INSERT INTO federation_peers (domain, public_url, their_pubkey, status) VALUES ('bf.test', 'https://bf.test', 'k', 'active')").run().lastInsertRowid;
  db.prepare('UPDATE users SET home_instance_id = ? WHERE id = ?').run(peer, remote);
  db.prepare('DELETE FROM server_members WHERE server_id = ? AND user_id IN (?, ?, ?)').run(s.id, missed, bot, remote);
  db.prepare("DELETE FROM meta WHERE key = 'site_members_backfilled'").run();
  migrateSiteMembers();
  const isMember = (sid, uid) => !!db.prepare('SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?').get(sid, uid);
  assert.ok(isMember(s.id, missed));
  assert.ok(!isMember(s.id, bot) && !isMember(s.id, remote) && !isMember(chat, missed));
  assert.ok(!isMember(s.id, WEBHOOK_SYSTEM_USER_ID));
});

test('server discovery lists public chat servers but never Sites', async () => {
  const staff = makeUser('st_disc');
  const s = await makeSite(staff, 'Hidden From Discover');
  db.prepare("INSERT INTO servers (name, owner_id, invite_code, visibility) VALUES ('Listed In Discover', ?, 'disc-chat', 'public')").run(staff);
  for (const url of ['/api/servers/discover', '/api/servers/discover?q=Discover']) {
    const r = await call('GET', url, { uid: staff });
    assert.ok(r.data.servers.some((x) => x.name === 'Listed In Discover'));
    assert.ok(!r.data.servers.some((x) => x.id === s.id));
  }
});

test('GET /:id reports canEdit for the owner and staff but not for other members; non-members are refused', async () => {
  const staff = makeUser('st_g1'); const plain = makeUser('st_g2');
  const s = await makeSite(staff);
  assert.equal((await call('GET', `/api/sites/${s.id}`, { uid: staff, perms: STAFF })).data.canEdit, true);
  assert.equal((await call('GET', `/api/sites/${s.id}`, { uid: plain })).data.canEdit, false);
  const outsider = makeUser('st_g3');
  db.prepare('DELETE FROM server_members WHERE server_id = ? AND user_id = ?').run(s.id, outsider);
  assert.equal((await call('GET', `/api/sites/${s.id}`, { uid: outsider })).status, 403);
});

test('file API: editors only, path-safe, conflict-aware', async () => {
  const staff = makeUser('st_f1'); const plain = makeUser('st_f2');
  const s = await makeSite(staff);
  const q = (p, extra = '') => `/api/sites/${s.id}/files/content?path=${encodeURIComponent(p)}${extra}`;
  assert.equal((await call('PUT', q('a.html'), { uid: plain, raw: '<p>x</p>' })).status, 403);
  const w = await call('PUT', q('árak lista.html'), { uid: staff, perms: STAFF, raw: '<p>x</p>' });
  assert.equal(w.status, 200);
  const r = await call('GET', q('árak lista.html'), { uid: staff, perms: STAFF });
  assert.equal(r.data.content, '<p>x</p>');
  assert.equal((await call('PUT', q('../evil.php'), { uid: staff, perms: STAFF, raw: 'x' })).status, 400);
  assert.equal((await call('PUT', q('árak lista.html', `&mtime=${w.data.mtimeMs - 9000}`), { uid: staff, perms: STAFF, raw: 'y' })).status, 409);
  assert.equal((await call('PUT', q('árak lista.html', `&mtime=${w.data.mtimeMs - 9000}&force=1`), { uid: staff, perms: STAFF, raw: 'y' })).status, 200);
  const list = await call('GET', `/api/sites/${s.id}/files`, { uid: staff, perms: STAFF });
  assert.ok(list.data.files.some((f) => f.path === 'árak lista.html'));
  assert.equal((await call('POST', `/api/sites/${s.id}/files/mkdir`, { uid: staff, perms: STAFF, json: { path: 'docs' } })).status, 200);
  assert.equal((await call('POST', `/api/sites/${s.id}/files/rename`, { uid: staff, perms: STAFF, json: { from: 'árak lista.html', to: 'docs/arak.html' } })).status, 200);
  assert.equal((await call('DELETE', `/api/sites/${s.id}/files?path=docs`, { uid: staff, perms: STAFF })).status, 200);
});

test('PATCH validates and normalises origins, requires an editor, and notifies members', async () => {
  const staff = makeUser('st_p1'); const plain = makeUser('st_p2');
  const s = await makeSite(staff);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: plain, json: { name: 'Z' } })).status, 403);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { origins: ['http://x.com'] } })).status, 400);
  const ok = await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { name: 'Renamed', origins: ['https://CDN.example.com/'] } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.server.name, 'Renamed');
  assert.deepEqual(JSON.parse(ok.data.server.site_csp_origins), ['https://cdn.example.com']);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE server_id = ? AND action = 'site_origins_change'").get(s.id));
  assert.equal(sent.at(-1).payload.type, 'server_update');
});

test('trusted sites mode: off by default, only an editor can flip it, boolean only, audited', async () => {
  const staff = makeUser('st_t1'); const plain = makeUser('st_t2');
  const s = await makeSite(staff);
  const trusted = () => db.prepare('SELECT site_trusted FROM servers WHERE id = ?').get(s.id).site_trusted;
  assert.equal(trusted(), 0);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: plain, json: { trusted: true } })).status, 403);
  assert.equal(trusted(), 0);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { trusted: 'yes' } })).status, 400);
  const on = await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { trusted: true } });
  assert.equal(on.status, 200);
  assert.equal(on.data.server.site_trusted, 1);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE server_id = ? AND action = 'site_trusted_change'").get(s.id));
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { name: 'Same' } })).data.server.site_trusted, 1);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { trusted: false } })).data.server.site_trusted, 0);
});

test('mobile availability: on by default, can be created off, editor-only boolean toggle, audited', async () => {
  const staff = makeUser('st_m1'); const plain = makeUser('st_m2');
  const s = await makeSite(staff);
  assert.equal(s.site_mobile, 1);
  const off = await call('POST', '/api/sites', { uid: staff, perms: STAFF, json: { name: 'Desktop only', mobile: false } });
  assert.equal(off.data.server.site_mobile, 0);
  assert.equal((await call('POST', '/api/sites', { uid: staff, perms: STAFF, json: { name: 'Bad', mobile: 'no' } })).status, 400);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: plain, json: { mobile: false } })).status, 403);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { mobile: 0 } })).status, 400);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { mobile: false } })).data.server.site_mobile, 0);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE server_id = ? AND action = 'site_mobile_change'").get(s.id));
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { mobile: true } })).data.server.site_mobile, 1);
});

test('a member can clear their own stored site data, a non-member cannot', async () => {
  const staff = makeUser('st_cl1'); const member = makeUser('st_cl2');
  const s = await makeSite(staff);
  const outsider = makeUser('st_cl3');
  db.prepare('INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)').run(s.id, member);
  const store = require('../lib/siteStorage');
  store.applyOps(s.id, member, [{ t: 'set', k: 'k', v: 'v' }]);
  store.applyOps(s.id, staff, [{ t: 'set', k: 'k', v: 'staff' }]);
  assert.equal((await call('DELETE', `/api/sites/${s.id}/storage`, { uid: outsider })).status, 403);
  assert.equal((await call('DELETE', `/api/sites/${s.id}/storage`, { uid: member })).status, 204);
  assert.deepEqual(store.snapshot(s.id, member).local, {});
  assert.equal(store.snapshot(s.id, staff).local.k, 'staff');
});

test('DELETE removes the row and folder for the owner or staff only', async () => {
  const staff = makeUser('st_d1'); const plain = makeUser('st_d2');
  const s = await makeSite(staff);
  assert.equal((await call('DELETE', `/api/sites/${s.id}`, { uid: plain })).status, 403);
  assert.equal((await call('DELETE', `/api/sites/${s.id}`, { uid: staff, perms: STAFF })).status, 200);
  assert.equal(db.prepare('SELECT 1 FROM servers WHERE id = ?').get(s.id), undefined);
  assert.equal(fs.existsSync(siteFiles.siteDir(s.id)), false);
  assert.equal(sent.at(-1).payload.type, 'server_delete');
});

test('GET /runtime is staff-only', async () => {
  const plain = makeUser('st_r1');
  assert.equal((await call('GET', '/api/sites/runtime', { uid: plain })).status, 403);
  const r = await call('GET', '/api/sites/runtime', { uid: plain, perms: STAFF });
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.ok, 'boolean');
});

test('chat routes refuse site servers; GET detail still works; a chat server is unaffected', async () => {
  const staff = makeUser('st_c1');
  const s = await makeSite(staff);
  assert.equal((await call('GET', `/api/servers/${s.id}`, { uid: staff })).status, 200);
  for (const [m, p] of [['PATCH', ''], ['DELETE', ''], ['POST', '/leave'], ['POST', '/channels'], ['GET', '/search?q=x'], ['POST', '/roles']]) {
    assert.equal((await call(m, `/api/servers/${s.id}${p}`, { uid: staff, perms: STAFF, json: {} })).status, 404, `${m} ${p}`);
  }
  const list = await call('GET', '/api/servers', { uid: staff });
  assert.ok(list.data.servers.some((x) => x.id === s.id && x.kind === 'site'));
  const created = await call('POST', '/api/servers', { uid: staff, json: { name: 'Chatty' } });
  assert.equal(created.status, 201);
  assert.equal((await call('GET', `/api/servers/${created.data.server.id}`, { uid: staff })).status, 200);
});

test('site icon: background/color via PATCH, picture upload and removal, editors only', async () => {
  const staff = makeUser('st_ic1'); const plain = makeUser('st_ic2');
  const s = await makeSite(staff);
  const row = () => db.prepare('SELECT icon_bg, icon_bg_color, icon_path FROM servers WHERE id = ?').get(s.id);
  assert.deepEqual({ ...row() }, { icon_bg: 1, icon_bg_color: '', icon_path: null });

  const r = await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { iconBackground: false, iconBgColor: '#aabbcc' } });
  assert.equal(r.status, 200);
  assert.deepEqual({ ...row() }, { icon_bg: 0, icon_bg_color: '#aabbcc', icon_path: null });
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: staff, perms: STAFF, json: { iconBgColor: 'red; x' } })).status, 400);
  assert.equal((await call('PATCH', `/api/sites/${s.id}`, { uid: plain, json: { iconBackground: true } })).status, 403);

  const form = () => { const fd = new FormData(); fd.append('icon', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'i.png'); return fd; };
  fs.mkdirSync(path.join(tmpDir, 'servericons'), { recursive: true });
  const up = await fetch(`${base}/api/sites/${s.id}/icon`, { method: 'POST', headers: { 'x-uid': String(staff), 'x-perms': String(STAFF) }, body: form() });
  assert.equal(up.status, 200);
  assert.match(row().icon_path, /^\/uploads\/servericons\/\d+-[0-9a-f]+\.png$/);
  const denied = await fetch(`${base}/api/sites/${s.id}/icon`, { method: 'POST', headers: { 'x-uid': String(plain), 'x-perms': '0' }, body: form() });
  assert.equal(denied.status, 403);

  assert.equal((await call('DELETE', `/api/sites/${s.id}/icon`, { uid: staff, perms: STAFF })).status, 200);
  assert.equal(row().icon_path, null);
});
