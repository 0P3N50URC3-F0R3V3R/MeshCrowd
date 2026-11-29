'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-test-'));
process.env.DISMESH_DATA_DIR = tmpDir;
const { db } = require('../db');
const { handleRpc } = require('../lib/remoteChannelRpc');
const { relayRemoteChannelEvent, relayProtectionChange } = require('../lib/remoteChannelEvents');
const hub = require('../socket/hub');
const { DEFAULT_EVERYONE_PERMISSIONS } = require('../lib/permissions');

test.after(() => { db.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

const run = (sql, ...args) => Number(db.prepare(sql).run(...args).lastInsertRowid);
const owner = run("INSERT INTO users (username, email, password_hash, display_name) VALUES ('o', 'o@t.local', 'h', 'o')");
const peerId = run("INSERT INTO federation_peers (domain, public_url, their_pubkey, status) VALUES ('r.test', 'https://r.test', 'PEM', 'active')");
const remote = run("INSERT INTO users (username, email, password_hash, display_name, home_instance_id, federated_uid) VALUES ('bob@r.test', 'bob@remote.invalid', 'x', 'bob', ?, 'bob@r.test')", peerId);
const serverId = run("INSERT INTO servers (name, owner_id, invite_code) VALUES ('S', ?, 'inv-f')", owner);
run('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)', serverId, owner);
run('INSERT INTO server_members (server_id, user_id) VALUES (?, ?)', serverId, remote);
run('INSERT INTO roles (server_id, name, permissions, position, is_default) VALUES (?, ?, ?, 0, 1)', serverId, '@everyone', DEFAULT_EVERYONE_PERMISSIONS);
const guarded = run("INSERT INTO channels (server_id, name, type, protect_flags) VALUES (?, 'vault', 'public', 12)", serverId);
const plain = run("INSERT INTO channels (server_id, name, type) VALUES (?, 'general', 'public')", serverId);

const peer = () => db.prepare('SELECT * FROM federation_peers WHERE id = ?').get(peerId);
const rpc = (type, extra) => handleRpc(peer(), type, { username: 'bob', serverId, ...extra });
const outbox = () => db.prepare('SELECT COUNT(*) AS n FROM federation_outbox').get().n;
const channel = (id) => db.prepare('SELECT * FROM channels WHERE id = ?').get(id);

test('an old peer never sees a protected channel', () => {
  assert.deepEqual(rpc('server_info').channels.map((c) => c.id), [plain]);
  for (const type of ['list_messages', 'list_threads', 'get_attachment', 'channel_message_create']) {
    const res = rpc(type, { channelId: guarded, content: 'x', attachmentId: 1 });
    assert.equal(res.status, 404, type);
    assert.equal(res.error, 'channel not found', type);
  }
});

test('an aware peer sees it with its flags', () => {
  const info = rpc('server_info', { protect: 1 });
  assert.equal(info.channels.find((c) => c.id === guarded).protectFlags, 12);
  assert.equal(rpc('list_messages', { channelId: guarded, protect: 1 }).ok, true);
});

test('rpc marks and unmarks the peer as protect aware', () => {
  rpc('server_info', { protect: 1 });
  assert.equal(peer().protect_aware, 1);
  rpc('server_info');
  assert.equal(peer().protect_aware, 0);
});

test('relay skips unaware peers for a protected channel only', () => {
  db.prepare('DELETE FROM federation_outbox').run();
  rpc('server_info');
  relayRemoteChannelEvent(channel(guarded), 'message_delete', { messageId: 1 });
  assert.equal(outbox(), 0);
  relayRemoteChannelEvent(channel(plain), 'message_delete', { messageId: 1 });
  assert.equal(outbox(), 1);
  rpc('server_info', { protect: 1 });
  relayRemoteChannelEvent(channel(guarded), 'message_delete', { messageId: 2 });
  assert.equal(outbox(), 2);
});

const rows = () => db.prepare('SELECT payload_json FROM federation_outbox ORDER BY id').all().map((r) => JSON.parse(r.payload_json));

test('every relayed event carries the channel switches', () => {
  db.prepare('DELETE FROM federation_outbox').run();
  rpc('server_info', { protect: 1 });
  relayRemoteChannelEvent(channel(guarded), 'message_delete', { messageId: 3 });
  relayRemoteChannelEvent(channel(plain), 'message_delete', { messageId: 4 });
  assert.deepEqual(rows().map((p) => p.protectFlags), [12, 0]);
});

test('a switch change is pushed to aware peers only, switching off included', () => {
  db.prepare('DELETE FROM federation_outbox').run();
  rpc('server_info');
  relayProtectionChange(channel(plain));
  assert.equal(outbox(), 0);
  rpc('server_info', { protect: 1 });
  relayProtectionChange(channel(guarded));
  relayProtectionChange(channel(plain));
  assert.deepEqual(rows().map((p) => [p.kind, p.channelId, p.protectFlags]), [['channel_protection', guarded, 12], ['channel_protection', plain, 0]]);
});

test('the home instance forwards a switch change to its viewers, normalized', () => {
  const sent = [];
  const original = hub.notifyUser;
  hub.notifyUser = (userId, payload) => sent.push({ userId, payload });
  try {
    const local = run("INSERT INTO users (username, email, password_hash, display_name) VALUES ('carol', 'carol@t.local', 'h', 'carol')");
    run('INSERT INTO remote_memberships (user_id, peer_id, remote_server_id) VALUES (?, ?, 77)', local, peerId);
    delete require.cache[require.resolve('../routes/federationApi')];
    const { inboxHandlers } = require('../routes/federationApi');
    inboxHandlers.remote_channel_event(peer(), { serverId: 77, channelId: 9, kind: 'channel_protection', viewers: ['carol'], protectFlags: 16 | 64 });
    inboxHandlers.remote_channel_event(peer(), { serverId: 77, channelId: 9, kind: 'message_delete', messageId: 1, viewers: ['carol'], protectFlags: 4 });
    assert.deepEqual(sent.map((s) => [s.payload.kind, s.payload.protectFlags]), [['channel_protection', 64], ['message_delete', 4]]);
  } finally { hub.notifyUser = original; }
});

test('the protection route announces the change to paired instances', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'routes', 'servers.js'), 'utf8');
  assert.match(src, /relayProtectionChange\(updated\)/);
});

test('the home instance sends protect:1 and normalizes what the peer reports', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'routes', 'remote.js'), 'utf8');
  assert.match(src, /protect: 1,/);
  assert.match(src, /protectFlags: normalizeFlags\(c\.protectFlags\)/);
});
