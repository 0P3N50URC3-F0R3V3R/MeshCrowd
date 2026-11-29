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
const hub = require('../socket/hub');
const sent = [];
hub.notifyUser = (userId, payload) => sent.push({ userId, payload });
hub.broadcastToChannel = () => {};
hub.broadcastToDm = () => {};
hub.isOnline = () => true;

const { notifyChannelMessage, notifyChannelEvent, notifyPin, notifyThreadStarted, setPref, pollOutbox } = require('../lib/notifications');
const { deliverDueReminders } = require('../lib/reminders');
const { serializeMessage } = require('../lib/messages');
const { PROTECT, redactMessage } = require('../lib/protection');
const { DEFAULT_EVERYONE_PERMISSIONS } = require('../lib/permissions');

const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(name, `${name}@t.local`, 'h', name).lastInsertRowid);
const setFlags = (flags) => db.prepare('UPDATE channels SET protect_flags = ? WHERE id = ?').run(flags, w.ch);
const row = (id) => db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
const channelRow = () => db.prepare('SELECT * FROM channels WHERE id = ?').get(w.ch);
const post = (scopeType, scopeId, content, authorId = w.author) => serializeMessage(row(Number(db.prepare('INSERT INTO messages (scope_type, scope_id, author_id, content) VALUES (?, ?, ?, ?)').run(scopeType, scopeId, authorId, content).lastInsertRowid)));
const noMentions = { userIds: [], roleIds: [], everyone: false, here: false };

let w; let server; let base;
test.before(async () => {
  const author = mkUser('author'); const reader = mkUser('reader');
  const sid = Number(db.prepare('INSERT INTO servers (name, owner_id, invite_code) VALUES (?, ?, ?)').run('Srv', author, 'inv-c').lastInsertRowid);
  db.prepare('INSERT INTO roles (server_id, name, permissions, position, is_default) VALUES (?, ?, ?, 0, 1)').run(sid, '@everyone', DEFAULT_EVERYONE_PERMISSIONS);
  db.prepare('INSERT INTO server_members (server_id, user_id) VALUES (?, ?), (?, ?)').run(sid, author, sid, reader);
  const ch = Number(db.prepare("INSERT INTO channels (server_id, name, type) VALUES (?, 'vault', 'public')").run(sid).lastInsertRowid);
  const other = Number(db.prepare("INSERT INTO channels (server_id, name, type) VALUES (?, 'open', 'public')").run(sid).lastInsertRowid);
  setPref(reader, 'channel', ch, 'all');
  setPref(reader, 'channel', other, 'all');
  w = { sid, ch, other, author, reader };
  const parent = post('channel', ch, 'zebra parent', reader);
  w.thread = Number(db.prepare('INSERT INTO threads (channel_id, parent_message_id, title, created_by) VALUES (?, ?, ?, ?)').run(ch, parent.id, 'Secret title', reader).lastInsertRowid);
  w.parentId = parent.id;
  w.reply = post('thread', w.thread, 'zebra in thread');

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const uid = Number(req.headers['x-uid']);
    if (uid) { req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid); req.sitePermissions = 0; req.session = { userId: uid }; }
    next();
  });
  app.use('/api/servers', require('../routes/servers'));
  app.use('/api/search', require('../routes/globalSearch'));
  app.use('/api/messages', require('../routes/messages'));
  app.use('/api', require('../routes/personal'));
  await new Promise((r) => { server = http.createServer(app).listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  server.close(); db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
test.beforeEach(() => { sent.length = 0; db.prepare('DELETE FROM notifications_outbox').run(); setFlags(0); });

const call = async (method, url, uid, json) => {
  const res = await fetch(base + url, { method, headers: { 'x-uid': String(uid), 'content-type': 'application/json' }, body: json === undefined ? undefined : JSON.stringify(json) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const outbox = () => pollOutbox(w.reader, 0).notifications;
const assertRedacted = (n) => {
  assert.equal(n.message.content, 'Protected message');
  assert.equal(n.message.protected, true);
  assert.equal(n.message.attachments.length, 0);
  assert.equal(n.protectFlags, PROTECT.notifyText);
  assert.ok(n.message.author.displayName);
  assert.equal(n.channelName, 'vault');
  assert.equal(JSON.stringify(n).includes('zebra'), false);
  assert.equal(JSON.stringify(n).includes('Secret title'), false);
};

test('redactMessage keeps only identity fields', () => {
  const out = redactMessage({ id: 1, content: 'x', embed: { t: 'x' }, poll: {}, replyTo: {}, attachments: [1] });
  assert.equal(out.embed, undefined);
  assert.equal(out.poll, undefined);
  assert.equal(out.replyTo, undefined);
  assert.equal(out.content, 'Protected message');
});

test('notifyText redacts socket and outbox for messages, thread replies, pins, thread starts and events', () => {
  setFlags(PROTECT.notifyText);
  const cases = [
    () => notifyChannelMessage(channelRow(), post('channel', w.ch, 'zebra plain'), noMentions),
    () => notifyChannelMessage(channelRow(), post('thread', w.thread, 'zebra reply'), noMentions),
    () => notifyPin(post('channel', w.ch, 'zebra pinned'), { id: w.author, displayName: 'author' }),
    () => notifyThreadStarted(channelRow(), { id: w.thread, title: 'Secret title' }, row(w.parentId), w.reply, { id: w.author, displayName: 'author' }),
    () => notifyChannelEvent(channelRow(), post('channel', w.ch, 'zebra event')),
  ];
  cases.forEach((run, i) => {
    sent.length = 0; db.prepare('DELETE FROM notifications_outbox').run();
    run();
    assert.equal(sent.length, 1, `case ${i} socket`);
    assertRedacted(sent[0].payload);
    assert.equal(outbox().length, 1, `case ${i} outbox`);
    assertRedacted(outbox()[0]);
  });
});

test('a mention in a redacted message still notifies as a mention', () => {
  setFlags(PROTECT.notifyText);
  setPref(w.reader, 'channel', w.ch, 'mentions');
  try {
    notifyChannelMessage(channelRow(), post('channel', w.ch, '@reader zebra'), { ...noMentions, userIds: [w.reader] });
    assert.equal(sent[0].payload.mentioned, true);
    assert.equal(outbox()[0].mentioned, true);
  } finally { setPref(w.reader, 'channel', w.ch, 'all'); }
});

test('rows stored before enabling are redacted on poll, and restored after disabling', () => {
  notifyChannelMessage(channelRow(), post('channel', w.ch, 'zebra early'), noMentions);
  assert.equal(outbox()[0].message.content, 'zebra early');
  setFlags(PROTECT.notifyText);
  assert.equal(outbox()[0].message.content, 'Protected message');
  setFlags(0);
  assert.equal(outbox()[0].message.content, 'zebra early');
});

test('unprotected channel output is unchanged', () => {
  notifyChannelMessage(channelRow(), post('channel', w.ch, 'zebra open'), noMentions);
  assert.equal(sent[0].payload.message.content, 'zebra open');
  assert.equal('protectFlags' in sent[0].payload, false);
  assert.equal('protectFlags' in outbox()[0], false);
});

test('reminder snippet is hidden by notifyText or outside', () => {
  for (const flags of [PROTECT.notifyText, PROTECT.outside]) {
    setFlags(flags);
    sent.length = 0;
    db.prepare('INSERT INTO message_reminders (user_id, message_id, remind_at) VALUES (?, ?, ?)').run(w.reader, w.reply.id, '2000-01-01T00:00:00.000Z');
    deliverDueReminders();
    assert.equal(sent[0].payload.snippet, 'Protected message');
    assert.equal(sent[0].payload.protected, true);
    assert.equal(sent[0].payload.protectFlags, flags);
  }
});

test('outside excludes the channel and its threads from searches that are not scoped to it', async () => {
  setFlags(PROTECT.outside);
  for (const url of [`/api/search?serverId=${w.sid}&q=zebra`, `/api/servers/${w.sid}/search?q=zebra`, `/api/servers/${w.sid}/search?q=vault&fields=channelNames`]) {
    const res = await call('GET', url, w.reader);
    assert.equal(res.status, 200, url);
    assert.deepEqual(res.data.messages, [], url);
  }
  const scoped = await call('GET', `/api/servers/${w.sid}/search?q=zebra&channelId=${w.ch}`, w.reader);
  assert.ok(scoped.data.messages.length >= 2);
  assert.ok(scoped.data.messages.every((m) => m.protectFlags === PROTECT.outside));
});

test('search results of other protected channels carry their flags', async () => {
  setFlags(PROTECT.capture);
  const res = await call('GET', `/api/search?serverId=${w.sid}&q=zebra`, w.reader);
  assert.ok(res.data.messages.length >= 2);
  assert.ok(res.data.messages.every((m) => m.protectFlags === PROTECT.capture));
});

test('outside redacts bookmark entries, thread messages included', async () => {
  db.prepare('INSERT OR IGNORE INTO message_bookmarks (user_id, message_id) VALUES (?, ?)').run(w.reader, w.reply.id);
  setFlags(PROTECT.outside);
  const entry = (await call('GET', '/api/bookmarks', w.reader)).data.bookmarks[0];
  assert.equal(entry.protectFlags, PROTECT.outside);
  assert.equal(entry.message.content, 'Protected message');
  assert.equal(JSON.stringify(entry).includes('zebra'), false);
  setFlags(PROTECT.capture);
  const plain = (await call('GET', '/api/bookmarks', w.reader)).data.bookmarks[0];
  assert.equal(plain.message.content, 'zebra in thread');
  assert.equal(plain.protectFlags, PROTECT.capture);
});

test('copy refuses forwarding channel and thread messages', async () => {
  const msg = post('channel', w.ch, 'zebra forward');
  setFlags(PROTECT.copy);
  for (const id of [msg.id, w.reply.id]) {
    const res = await call('POST', `/api/messages/${id}/forward`, w.reader, { scopeType: 'channel', scopeId: w.other });
    assert.equal(res.status, 403);
    assert.equal(res.data.code, 'protected');
  }
  const dm = Number(db.prepare('INSERT INTO dm_channels (is_group, created_by) VALUES (0, ?)').run(w.reader).lastInsertRowid);
  db.prepare('INSERT INTO dm_members (dm_channel_id, user_id) VALUES (?, ?), (?, ?)').run(dm, w.reader, dm, w.author);
  const dmMsg = post('dm', dm, 'hello');
  assert.equal((await call('POST', `/api/messages/${dmMsg.id}/forward`, w.reader, { scopeType: 'channel', scopeId: w.other })).status, 201);
});
