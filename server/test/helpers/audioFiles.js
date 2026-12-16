'use strict';

// Tiny audio files built in memory for the tag scanner tests.
const zlib = require('node:zlib');

const u32le = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u32be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const riffChunk = (id, data) => Buffer.concat([Buffer.from(id), u32le(data.length), data, Buffer.alloc(data.length % 2)]);

// One second of 8 kHz mono 8-bit silence with a LIST/INFO tag block.
function taggedWav({ title = '', artist = '' } = {}) {
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(8000, 4);
  fmt.writeUInt32LE(8000, 8); fmt.writeUInt16LE(1, 12); fmt.writeUInt16LE(8, 14);
  const tags = [['INAM', title], ['IART', artist]].filter(([, v]) => v).map(([id, v]) => riffChunk(id, Buffer.from(`${v}\0`)));
  const body = Buffer.concat([Buffer.from('WAVE'), riffChunk('fmt ', fmt), riffChunk('LIST', Buffer.concat([Buffer.from('INFO'), ...tags])), riffChunk('data', Buffer.alloc(8000, 128))]);
  return Buffer.concat([Buffer.from('RIFF'), u32le(body.length), body]);
}

// ID3v2.3 tag followed by a few silent MPEG1 layer III frames.
function taggedMp3({ title = '', picture = null } = {}) {
  const frame = (id, data) => Buffer.concat([Buffer.from(id), u32be(data.length), Buffer.alloc(2), data]);
  const frames = [];
  if (title) frames.push(frame('TIT2', Buffer.concat([Buffer.from([0]), Buffer.from(title, 'latin1')])));
  if (picture) frames.push(frame('APIC', Buffer.concat([Buffer.from([0]), Buffer.from('image/png\0'), Buffer.from([3, 0]), picture])));
  const body = Buffer.concat(frames);
  const size = Buffer.from([(body.length >> 21) & 127, (body.length >> 14) & 127, (body.length >> 7) & 127, body.length & 127]);
  const mpeg = Buffer.alloc(417);
  mpeg.set([0xff, 0xfb, 0x90, 0x00]);
  return Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0]), size, body, mpeg, mpeg, mpeg, mpeg]);
}

function png(w, h) {
  const chunk = (type, data) => {
    const td = Buffer.concat([Buffer.from(type), data]);
    return Buffer.concat([u32be(data.length), td, u32be(zlib.crc32(td) >>> 0)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 3 + 1) * h, 90);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

module.exports = { taggedWav, taggedMp3, png };
