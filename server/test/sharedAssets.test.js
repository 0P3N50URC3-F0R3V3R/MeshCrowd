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

const { db, migrateSharedAssets } = require('../db');
const { SITE_PERMISSIONS, DEFAULT_EVERYONE_PERMISSIONS } = require('../lib/permissions');

let n = 0;
const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(`${name}${++n}`, `${name}${n}@t.local`, 'h', name).lastInsertRowid);

let server; let base;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = Number(req.headers['x-site-perms']) || 0; }
    next();
  });
  app.use('/api/admin', require('../routes/admin'));
  app.use('/api/servers', require('../routes/servers'));
  app.use('/api/servers/:id/channels/:channelId/messages', require('../routes/channelMessages'));
  app.use('/api/dms', require('../routes/dms'));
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
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method,
    headers: { 'x-uid': String(uid), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

const siteAdmin = { 'x-site-perms': String(SITE_PERMISSIONS.SITE_ADMINISTRATOR) };
const serverStaff = { 'x-site-perms': String(SITE_PERMISSIONS.MANAGE_ANY_SERVER) };
const FIELD = { emoji: ['image', 'image/png'], stickers: ['image', 'image/png'], sounds: ['audio', 'audio/mpeg'] };
function form(kind, name) {
  const [field, type] = FIELD[kind];
  const fd = new FormData();
  fd.append('name', name);
  fd.append(field, new Blob([Buffer.from('x')], { type }), 'f');
  return fd;
}

function world() {
  const owner = mkUser('owner');
  const outsider = mkUser('out');
  const serverId = Number(db.prepare('INSERT INTO servers (name, owner_id, invite_code) VALUES (?, ?, ?)').run('S', owner, `inv${++n}abcde`).lastInsertRowid);
  db.prepare('INSERT INTO roles (server_id, name, permissions, is_default) VALUES (?, ?, ?, 1)').run(serverId, '@everyone', DEFAULT_EVERYONE_PERMISSIONS);
  db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)').run(serverId, owner);
  const channelId = Number(db.prepare("INSERT INTO channels (server_id, name, type) VALUES (?, 'general', 'public')").run(serverId).lastInsertRowid);
  const dmId = Number(db.prepare('INSERT INTO dm_channels (is_group, created_by) VALUES (1, ?)').run(owner).lastInsertRowid);
  for (const u of [owner, outsider]) db.prepare('INSERT INTO dm_members (dm_channel_id, user_id) VALUES (?, ?)').run(dmId, u);
  return { owner, outsider, serverId, channelId, dmId };
}

test('only a site administrator edits the shared set', async () => {
  const w = world();
  for (const kind of Object.keys(FIELD)) {
    assert.equal((await call(w.owner, 'POST', `/api/admin/servers/shared/${kind}`, form(kind, `no_${kind}`), serverStaff)).status, 403, kind);
    assert.equal((await call(w.owner, 'GET', `/api/admin/servers/shared/${kind}`, null, serverStaff)).status, 403, kind);
    assert.equal((await call(w.owner, 'POST', `/api/admin/servers/shared/${kind}`, form(kind, `yes_${kind}`), siteAdmin)).status, 201, kind);
    assert.equal((await call(w.owner, 'POST', `/api/admin/servers/shared/${kind}`, form(kind, `YES_${kind}`), siteAdmin)).status, 409, kind);
  }
});

test('shared items appear on every server, and the server\'s own wins a name clash', async () => {
  const w = world();
  for (const kind of Object.keys(FIELD)) {
    await call(w.owner, 'POST', `/api/admin/servers/shared/${kind}`, form(kind, `all_${kind}`), siteAdmin);
    await call(w.owner, 'POST', `/api/admin/servers/shared/${kind}`, form(kind, `dup_${kind}`), siteAdmin);
    assert.equal((await call(w.owner, 'POST', `/api/servers/${w.serverId}/${kind}`, form(kind, `dup_${kind}`))).status, 201, kind);
  }
  const { data } = await call(w.owner, 'GET', `/api/servers/${w.serverId}`);
  for (const [kind, key] of [['emoji', 'customEmoji'], ['stickers', 'stickers'], ['sounds', 'sounds']]) {
    const mine = data[key].filter((a) => a.name.endsWith(`_${kind}`));
    assert.equal(mine.find((a) => a.name === `all_${kind}`).server_id, null, kind);
    assert.deepEqual(mine.filter((a) => a.name === `dup_${kind}`).map((a) => a.server_id), [w.serverId], kind);
  }
});

test('a server cannot delete or rename a shared item', async () => {
  const w = world();
  const { data } = await call(w.owner, 'POST', '/api/admin/servers/shared/stickers', form('stickers', 'keep_me'), siteAdmin);
  assert.equal((await call(w.owner, 'DELETE', `/api/servers/${w.serverId}/stickers/${data.sticker.id}`)).status, 404);
  assert.equal((await call(w.owner, 'PATCH', `/api/servers/${w.serverId}/stickers/${data.sticker.id}`, { name: 'mine' })).status, 404);
  assert.equal((await call(w.owner, 'DELETE', `/api/admin/servers/shared/stickers/${data.sticker.id}`, null, siteAdmin)).status, 200);
});

test('shared stickers and sounds can be posted in channels and DMs, even by someone with no server', async () => {
  const w = world();
  const sticker = (await call(w.owner, 'POST', '/api/admin/servers/shared/stickers', form('stickers', 'wave'), siteAdmin)).data.sticker;
  const sound = (await call(w.owner, 'POST', '/api/admin/servers/shared/sounds', form('sounds', 'horn'), siteAdmin)).data.sound;
  await call(w.owner, 'POST', '/api/admin/servers/shared/emoji', form('emoji', 'party'), siteAdmin);

  const url = `/api/servers/${w.serverId}/channels/${w.channelId}/messages`;
  assert.equal((await call(w.owner, 'POST', url, { stickerId: sticker.id })).data.message.sticker.name, 'wave');
  assert.equal((await call(w.owner, 'POST', url, { soundId: sound.id })).data.message.sound.name, 'horn');

  assert.ok((await call(w.outsider, 'GET', '/api/dms/stickers')).data.stickers.some((s) => s.name === 'wave'));
  assert.ok((await call(w.outsider, 'GET', '/api/dms/sounds')).data.sounds.some((s) => s.name === 'horn'));
  const emoji = (await call(w.outsider, 'GET', `/api/dms/${w.dmId}/emoji`)).data.emoji.find((e) => e.name === 'party');
  assert.equal(emoji.shared, true);
  assert.equal((await call(w.outsider, 'POST', `/api/dms/${w.dmId}/messages`, { stickerId: sticker.id })).data.message.sticker.name, 'wave');
  assert.equal((await call(w.outsider, 'POST', `/api/dms/${w.dmId}/messages`, { soundId: sound.id })).data.message.sound.name, 'horn');
});

test('another server\'s sound stays unusable in a DM and a channel', async () => {
  const a = world();
  const b = world();
  const sound = (await call(a.owner, 'POST', `/api/servers/${a.serverId}/sounds`, form('sounds', 'private_one'))).data.sound;
  assert.equal((await call(b.owner, 'POST', `/api/dms/${b.dmId}/messages`, { soundId: sound.id })).status, 400);
  assert.equal((await call(b.owner, 'POST', `/api/servers/${b.serverId}/channels/${b.channelId}/messages`, { soundId: sound.id })).status, 400);
});

test('an older database is migrated without losing items or message links', () => {
  const w = world();
  db.prepare('UPDATE messages SET sticker_id = NULL').run();
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(`
    DROP TABLE stickers;
    CREATE TABLE stickers (id INTEGER PRIMARY KEY AUTOINCREMENT, server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', image_path TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
    CREATE UNIQUE INDEX idx_stickers_server_name ON stickers(server_id, name COLLATE NOCASE);`);
  db.exec('PRAGMA foreign_keys = ON');
  const id = Number(db.prepare("INSERT INTO stickers (server_id, name, image_path) VALUES (?, 'old', '/uploads/stickers/o.png')").run(w.serverId).lastInsertRowid);
  const messageId = Number(db.prepare("INSERT INTO messages (scope_type, scope_id, author_id, content, sticker_id) VALUES ('channel', ?, ?, '', ?)").run(w.channelId, w.owner, id).lastInsertRowid);

  migrateSharedAssets();
  migrateSharedAssets();

  assert.equal(db.prepare('SELECT name FROM stickers WHERE id = ?').get(id).name, 'old');
  assert.equal(db.prepare('SELECT sticker_id FROM messages WHERE id = ?').get(messageId).sticker_id, id);
  db.prepare("INSERT INTO stickers (server_id, name, image_path) VALUES (NULL, 'now_shared', 'x')").run();
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'idx_stickers_server_name'").get());
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.prepare('DELETE FROM stickers WHERE id = ?').run(id);
  assert.equal(db.prepare('SELECT sticker_id FROM messages WHERE id = ?').get(messageId).sticker_id, null);
});
