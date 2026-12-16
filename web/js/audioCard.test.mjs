import test from 'node:test';
import assert from 'node:assert/strict';
import { audioCardHtml, isPlayerAudio, nextIndex } from './audioCard.js';

const att = { url: '/uploads/attachments/channel-1/a.mp3', fileName: 'a <b>.mp3', mimeType: 'audio/mpeg' };

test('isPlayerAudio: the four music formats, never voice messages or video', () => {
  for (const mimeType of ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/flac', 'audio/x-flac']) assert.ok(isPlayerAudio({ ...att, mimeType }), mimeType);
  assert.equal(isPlayerAudio({ ...att, voiceMs: 900 }), false);
  assert.equal(isPlayerAudio({ ...att, mimeType: 'video/ogg' }), false);
  assert.equal(isPlayerAudio({ ...att, mimeType: 'audio/webm' }), false);
});

test('without tags the card shows the escaped file name', () => {
  const html = audioCardHtml(att, { messageId: 5 });
  assert.match(html, /a &lt;b&gt;\.mp3/);
  assert.ok(!html.includes('<b>'));
  assert.ok(!html.includes('<img'));
});

test('tags and cover are shown and escaped', () => {
  const html = audioCardHtml({ ...att, audio: { title: '"Quoted"', artist: 'A&B', durationMs: 61000, coverUrl: `${att.url}.cover.jpg` } }, { messageId: 5 });
  assert.match(html, /&quot;Quoted&quot;/);
  assert.match(html, /A&amp;B/);
  assert.match(html, /a\.mp3\.cover\.jpg/);
  assert.match(html, /1:01/);
});

test('nextIndex stops at both ends and survives a missing song', () => {
  const q = [{ src: 'a' }, { src: 'b' }];
  assert.equal(nextIndex(q, 'a', 1), 1);
  assert.equal(nextIndex(q, 'b', 1), -1);
  assert.equal(nextIndex(q, 'a', -1), -1);
  assert.equal(nextIndex(q, 'gone', 1), -1);
});
