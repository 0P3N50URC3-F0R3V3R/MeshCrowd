'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const zlib = require('node:zlib');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-test-'));
process.env.DISMESH_DATA_DIR = tmpDir;

const { db } = require('../db');
const { seal, open } = require('../lib/atRest');
const { sealBufferTo, isSealedFile, readAll } = require('../lib/fileSeal');
const audioMeta = require('../lib/audioMeta');
const { taggedWav, taggedMp3, png } = require('./helpers/audioFiles');

test.after(async () => {
  db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const userId = Number(db.prepare("INSERT INTO users (username, email, password_hash, display_name) VALUES ('a', 'a@t.local', 'h', 'a')").run().lastInsertRowid);

let n = 0;
async function attach(buf, { name = 'song.wav', mime = 'audio/wav', scope = 'channel', voiceMs = null } = {}) {
  const messageId = Number(db.prepare('INSERT INTO messages (scope_type, scope_id, author_id, content) VALUES (?, 1, ?, ?)').run(scope, userId, '').lastInsertRowid);
  const folder = `${scope}-1`;
  const stored = scope === 'dm' ? `${++n}.bin` : `${++n}-${name}`;
  const dir = path.join(tmpDir, 'attachments', folder);
  fs.mkdirSync(dir, { recursive: true });
  const disk = path.join(dir, stored);
  if (scope === 'dm') await sealBufferTo(buf, disk); else fs.writeFileSync(disk, buf);
  const id = Number(db.prepare('INSERT INTO attachments (message_id, file_path, file_name, mime_type, size_bytes, voice_ms) VALUES (?, ?, ?, ?, ?, ?)')
    .run(messageId, `/uploads/attachments/${folder}/${stored}`, scope === 'dm' ? seal(name) : name, mime, buf.length, voiceMs).lastInsertRowid);
  return { id, messageId, disk, row: () => db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) };
}

test('title, artist and duration come from the tags', async () => {
  const a = await attach(taggedWav({ title: 'Blue Monday', artist: 'New Order' }));
  await audioMeta.scanMessage(a.messageId);
  const info = audioMeta.audioInfo(a.row());
  assert.equal(info.title, 'Blue Monday');
  assert.equal(info.artist, 'New Order');
  assert.equal(info.durationMs, 1000);
  assert.equal(info.coverUrl, null);
});

test('a corrupt file is marked scanned with no tags', async () => {
  const a = await attach(Buffer.from('this is not audio at all'), { name: 'broken.mp3', mime: 'audio/mpeg' });
  await audioMeta.scanMessage(a.messageId);
  assert.equal(a.row().audio_scanned, 1);
  assert.deepEqual(audioMeta.audioInfo(a.row()), { title: null, artist: null, durationMs: null, coverUrl: null });
});

test('long and multi-line tag text is trimmed to one line', async () => {
  const a = await attach(taggedWav({ title: `a\nb${'x'.repeat(500)}`, artist: '' }));
  await audioMeta.scanMessage(a.messageId);
  const { title, artist } = audioMeta.audioInfo(a.row());
  assert.equal(title.length, 200);
  assert.ok(!title.includes('\n'));
  assert.equal(artist, null);
});

test('an embedded picture becomes a cover file beside the song', async () => {
  const a = await attach(taggedMp3({ title: 'With art', picture: png(8, 8) }), { name: 'art.mp3', mime: 'audio/mpeg' });
  await audioMeta.scanMessage(a.messageId);
  const info = audioMeta.audioInfo(a.row());
  assert.equal(info.coverUrl, `${a.row().file_path}.cover.jpg`);
  const cover = fs.readFileSync(`${a.disk}.cover.jpg`);
  assert.ok(cover[0] === 0xff && cover[1] === 0xd8 || cover.subarray(1, 4).toString() === 'PNG');
  audioMeta.unlinkCover(a.disk);
  assert.equal(fs.existsSync(`${a.disk}.cover.jpg`), false);
});

test('a DM song keeps title and cover sealed', async () => {
  const a = await attach(taggedMp3({ title: 'Secret', picture: png(8, 8) }), { name: 's.mp3', mime: 'audio/mpeg', scope: 'dm' });
  await audioMeta.scanMessage(a.messageId);
  assert.notEqual(a.row().audio_title, 'Secret');
  assert.equal(open(a.row().audio_title), 'Secret');
  assert.equal(audioMeta.audioInfo(a.row()).title, 'Secret');
  assert.ok(isSealedFile(`${a.disk}.cover.jpg`));
  assert.ok(readAll(`${a.disk}.cover.jpg`).length > 0);
});

test('a picture that is not a JPEG or PNG is not stored', async () => {
  const a = await attach(taggedMp3({ title: 'Evil', picture: Buffer.from('<svg onload="x()"/>') }), { name: 'e.mp3', mime: 'audio/mpeg' });
  await audioMeta.scanMessage(a.messageId);
  assert.equal(audioMeta.audioInfo(a.row()).coverUrl, null);
  assert.equal(fs.existsSync(`${a.disk}.cover.jpg`), false);
});

test('voice messages and other files are left alone', async () => {
  const voice = await attach(taggedWav({ title: 'x' }), { voiceMs: 1000 });
  const text = await attach(Buffer.from('hi'), { name: 'a.txt', mime: 'text/plain' });
  await audioMeta.scanMessage(voice.messageId);
  await audioMeta.scanMessage(text.messageId);
  assert.equal(audioMeta.audioInfo(voice.row()), null);
  assert.equal(audioMeta.audioInfo(text.row()), null);
});

test('a flac sent with a generic type gets an audio type', async () => {
  const a = await attach(taggedWav({ title: 'generic' }), { name: 'g.wav', mime: 'application/octet-stream' });
  await audioMeta.scanMessage(a.messageId);
  assert.equal(a.row().mime_type, 'audio/wav');
});

test('a scan that outlasts the upload still tells open clients, once', async () => {
  const a = await attach(taggedWav({ title: 'slow' }));
  const told = [];
  audioMeta.setNotifier((msg) => told.push(msg.id));
  await audioMeta.scanMessage(a.messageId, 0);
  await audioMeta.scanAttachment(a.row());
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(told, [a.messageId]);
  audioMeta.setNotifier(() => {});
});

test('a generic DM upload is recognised by its original name', async () => {
  const a = await attach(taggedWav({ title: 'dm generic' }), { name: 'd.wav', mime: 'application/octet-stream', scope: 'dm' });
  const other = await attach(Buffer.from('zip'), { name: 'd.zip', mime: 'application/octet-stream', scope: 'dm' });
  await audioMeta.sweep(100);
  assert.equal(audioMeta.audioInfo(a.row()).title, 'dm generic');
  assert.equal(other.row().audio_scanned, 1);
  assert.equal(audioMeta.audioInfo(other.row()), null);
});

test('the sweep picks up unscanned rows once', async () => {
  const a = await attach(taggedWav({ title: 'later' }));
  const ids = await audioMeta.sweep(100);
  assert.ok(ids.includes(a.messageId));
  assert.ok(!(await audioMeta.sweep(100)).includes(a.messageId));
});

test('zlib sanity: the helper PNG is valid', () => {
  const buf = png(2, 2);
  assert.ok(zlib.inflateSync(buf.subarray(41, buf.length - 16)).length > 0);
});
