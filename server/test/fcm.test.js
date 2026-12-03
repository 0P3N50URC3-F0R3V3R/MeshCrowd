'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-fcm-'));
process.env.DISMESH_DATA_DIR = tmpDir;

const { db } = require('../db');
const push = require('../lib/pushEndpoints');
const fcm = require('../lib/team/fcm');
const { recordOutbox } = require('../lib/notifications');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const TOKEN = `fcm:dev1:APA91${'a'.repeat(100)}`;

let n = 0;
const mkUser = (name) => Number(db.prepare('INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)').run(`${name}${++n}`, `${name}${n}@t.local`, 'h', name).lastInsertRowid);
const waitFor = async (cond, ms = 2000) => { const end = Date.now() + ms; while (Date.now() < end) { if (cond()) return true; await new Promise((r) => setTimeout(r, 10)); } return cond(); };
const notify = (uid) => recordOutbox(uid, { scopeType: 'dm', scopeId: 1, message: { id: 1, content: 'secret text' }, mentioned: true });

let google; let hits; let sendAnswer;
const keyFile = path.join(tmpDir, 'fcm-service-account.json');
const writeKey = () => fs.writeFileSync(keyFile, JSON.stringify({
  project_id: 'p1', client_email: 'svc@p1.iam.example', token_uri: `${fcm.settings.apiBase}/token`,
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
}));

test.before(async () => {
  google = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      hits.push({ url: req.url, body, auth: req.headers.authorization });
      if (req.url === '/token') return res.writeHead(200, { 'content-type': 'application/json' }).end('{"access_token":"at-1","expires_in":3600}');
      const [status, json] = sendAnswer();
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(json));
    });
  });
  await new Promise((r) => google.listen(0, '127.0.0.1', r));
  fcm.settings.apiBase = `http://127.0.0.1:${google.address().port}`;
  push.settings.coalesceMs = 30;
});
test.beforeEach(() => { hits = []; sendAnswer = () => [200, { name: 'ok' }]; fs.rmSync(keyFile, { force: true }); fcm._reset(); push._reset(); });
test.after(async () => { google.close(); db.close(); await new Promise((r) => setTimeout(r, 200)); fs.rmSync(tmpDir, { recursive: true, force: true }); });

test('a Google address is refused without a key file and accepted with one', () => {
  const u = mkUser('key');
  assert.throws(() => push.register(u, TOKEN), { status: 400 });
  writeKey();
  assert.equal(push.register(u, TOKEN, 'Xiaomi').endpoint, TOKEN);
  assert.throws(() => push.register(u, 'fcm:short'), { status: 400 });
  assert.throws(() => push.register(u, `fcm:${'a'.repeat(30)} space`), { status: 400 });
});

test('a notification sends a signed high-priority wake-up without message content', async () => {
  writeKey();
  const u = mkUser('wake');
  push.register(u, TOKEN);
  notify(u);
  assert.ok(await waitFor(() => hits.length === 2));
  const grant = new URLSearchParams(hits[0].body);
  assert.equal(grant.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [head, claims, sig] = grant.get('assertion').split('.');
  assert.ok(crypto.verify('RSA-SHA256', Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(sig, 'base64url')));
  const c = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.equal(c.iss, 'svc@p1.iam.example');
  assert.equal(c.scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assert.equal(hits[1].url, '/v1/projects/p1/messages:send');
  assert.equal(hits[1].auth, 'Bearer at-1');
  const { message } = JSON.parse(hits[1].body);
  assert.equal(message.token, TOKEN.slice(4));
  assert.deepEqual(message.data, { t: 'wake' });
  assert.equal(message.android.priority, 'HIGH');
  assert.equal(message.notification, undefined);
  assert.ok(!hits[1].body.includes('secret text'));
  assert.ok(await waitFor(() => !!push.list(u)[0].lastOkAt));
});

test('the access token is reused', async () => {
  writeKey();
  assert.equal(await fcm.send(TOKEN), 'ok');
  assert.equal(await fcm.send(TOKEN), 'ok');
  assert.equal(hits.filter((h) => h.url === '/token').length, 1);
});

test('an unregistered token is forgotten, other errors count as failures', async () => {
  writeKey();
  const u = mkUser('gone');
  push.register(u, TOKEN);
  const row = () => db.prepare('SELECT * FROM push_endpoints WHERE user_id = ?').get(u);
  sendAnswer = () => [500, {}];
  await push.send(row());
  assert.equal(push.list(u)[0].failures, 1);
  sendAnswer = () => [404, { error: { details: [{ errorCode: 'UNREGISTERED' }] } }];
  await push.send(row());
  assert.equal(push.list(u).length, 0);
});

test('a phone that signs into another account no longer wakes for the previous one', () => {
  writeKey();
  const a = mkUser('first'); const b = mkUser('second');
  push.register(a, TOKEN);
  push.register(b, TOKEN);
  assert.equal(push.list(a).length, 0);
  assert.equal(push.list(b).length, 1);
});
