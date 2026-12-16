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
const { taggedMp3, png } = require('./helpers/audioFiles');

const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(name, `${name}@t.local`, 'h', name).lastInsertRowid);
const member = mkUser('member');
const other = mkUser('other');
const outsider = mkUser('outsider');
const dm = Number(db.prepare('INSERT INTO dm_channels (is_group, created_by) VALUES (1, ?)').run(member).lastInsertRowid);
for (const uid of [member, other]) db.prepare('INSERT INTO dm_members (dm_channel_id, user_id) VALUES (?, ?)').run(dm, uid);

let server; let base;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = 0; }
    next();
  });
  app.use('/uploads/attachments', require('../routes/dmFiles'));
  app.use('/api/dms', require('../routes/dms'));
  app.use('/api/messages', require('../routes/messages'));
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  server.close(); db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const get = (url, uid) => fetch(base + url, { headers: { 'x-uid': String(uid) } });

test('an uploaded song arrives with its tags, a members-only cover, and takes the cover with it when deleted', async () => {
  const fd = new FormData();
  fd.append('content', '');
  fd.append('files', new Blob([taggedMp3({ title: 'Route song', picture: png(8, 8) })], { type: 'audio/mpeg' }), 'route.mp3');
  const res = await fetch(`${base}/api/dms/${dm}/messages`, { method: 'POST', headers: { 'x-uid': String(member) }, body: fd });
  assert.equal(res.status, 201);
  const { message } = await res.json();
  const att = message.attachments[0];
  assert.equal(att.audio.title, 'Route song');
  assert.equal(att.audio.coverUrl, `${att.url}.cover.jpg`);

  const cover = await get(att.audio.coverUrl, other);
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get('content-type'), 'image/jpeg');
  assert.match(cover.headers.get('content-disposition'), /^inline/);
  assert.ok((await cover.arrayBuffer()).byteLength > 0);
  assert.equal((await get(att.audio.coverUrl, outsider)).status, 404);

  const disk = path.join(tmpDir, att.url.replace('/uploads/', ''));
  assert.ok(fs.existsSync(`${disk}.cover.jpg`));
  const del = await fetch(`${base}/api/messages/${message.id}`, { method: 'DELETE', headers: { 'x-uid': String(member) } });
  assert.ok(del.ok);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(fs.existsSync(`${disk}.cover.jpg`), false);
});

test('a DM file that is itself called .cover.jpg is still served', async () => {
  const fd = new FormData();
  fd.append('content', '');
  fd.append('files', new Blob([png(4, 4)], { type: 'image/png' }), 'x.cover.jpg');
  const res = await fetch(`${base}/api/dms/${dm}/messages`, { method: 'POST', headers: { 'x-uid': String(member) }, body: fd });
  const att = (await res.json()).message.attachments[0];
  assert.equal((await get(att.url, other)).status, 200);
});
