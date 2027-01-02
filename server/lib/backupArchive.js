'use strict';

// Builds one backup archive. lib/backup.js runs this file on a worker thread, so nothing here may load the
// application (the database module would open and migrate a second connection).
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { parentPort, workerData } = require('node:worker_threads');

const MEDIA_DIRS = ['avatars', 'banners', 'cards', 'emoji', 'stickers', 'sounds', 'servericons', 'channelicons', 'foldericons', 'roleicons', 'threadicons', 'webhookicons'];
const DB_ENTRY = 'db/dismesh.db';
const MAX_ENTRY_BYTES = 0x7fffffff;

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

function dosDateTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: (Math.max(d.getFullYear() - 1980, 0) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

function writeZip(file, entries, when) {
  const { time, date } = dosDateTime(when);
  const fd = fs.openSync(file, 'wx');
  const centrals = [];
  let offset = 0;
  const write = (buf) => { fs.writeSync(fd, buf); offset += buf.length; };
  try {
    for (const { name, data } of entries) {
      if (data.length > MAX_ENTRY_BYTES) throw new Error(`${name} is too large to archive`);
      const nameBuf = Buffer.from(name, 'utf8');
      const deflated = zlib.deflateRawSync(data);
      const store = deflated.length >= data.length;
      const body = store ? data : deflated;
      const method = store ? 0 : 8;
      const crc = zlib.crc32(data);
      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(0x0800, 6);
      lh.writeUInt16LE(method, 8);
      lh.writeUInt16LE(time, 10);
      lh.writeUInt16LE(date, 12);
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(body.length, 18);
      lh.writeUInt32LE(data.length, 22);
      lh.writeUInt16LE(nameBuf.length, 26);
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(0x0800, 8);
      ch.writeUInt16LE(method, 10);
      ch.writeUInt16LE(time, 12);
      ch.writeUInt16LE(date, 14);
      ch.writeUInt32LE(crc, 16);
      ch.writeUInt32LE(body.length, 20);
      ch.writeUInt32LE(data.length, 24);
      ch.writeUInt16LE(nameBuf.length, 28);
      ch.writeUInt32LE(offset, 42);
      centrals.push(ch, nameBuf);
      write(lh);
      write(nameBuf);
      write(body);
    }
    const cd = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(cd.length, 12);
    end.writeUInt32LE(offset, 16);
    write(cd);
    write(end);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function safeEntryName(name) {
  if (typeof name !== 'string' || !name || name.length > 512) return false;
  if (/[\0\\:]/.test(name) || name.startsWith('/')) return false;
  return name.split('/').every((s) => s !== '' && s !== '.' && s !== '..');
}

function collectMedia(dataDir, maxBytes) {
  const out = [];
  const walk = (abs, rel) => {
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const a = path.join(abs, ent.name);
      const r = `${rel}/${ent.name}`;
      if (ent.isDirectory()) walk(a, r);
      else if (ent.isFile() && safeEntryName(r) && fs.statSync(a).size <= maxBytes) out.push({ name: r, file: a });
    }
  };
  for (const dir of MEDIA_DIRS) {
    const abs = path.join(dataDir, dir);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) walk(abs, `media/${dir}`);
  }
  return out;
}

function snapshotDb(dataDir, target) {
  const dbFile = path.join(dataDir, 'dismesh.db');
  if (!fs.existsSync(dbFile)) return false;
  const src = new DatabaseSync(dbFile);
  try {
    src.exec('PRAGMA busy_timeout = 5000;');
    src.prepare('VACUUM INTO ?').run(target);
  } finally { src.close(); }
  return true;
}

function build({ dataDir, snap, tmp, finalPath, config, maxBytes }) {
  if (!snapshotDb(dataDir, snap)) throw new Error('no database to back up');
  const items = [{ name: DB_ENTRY, data: fs.readFileSync(snap) }];
  if (config) items.push({ name: 'config.json', data: Buffer.from(JSON.stringify(config, null, 2)) });
  for (const m of collectMedia(dataDir, maxBytes)) {
    try { items.push({ name: m.name, data: fs.readFileSync(m.file) }); } catch { /* file vanished mid-backup */ }
  }
  const createdAt = new Date();
  const manifest = {
    version: 1,
    createdAt: createdAt.toISOString(),
    files: items.map((i) => ({ name: i.name, size: i.data.length, sha256: sha256(i.data) })),
  };
  writeZip(tmp, [...items, { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) }], createdAt);
  fs.renameSync(tmp, finalPath);
  return { files: items.length + 1, sizeBytes: fs.statSync(finalPath).size };
}

if (workerData?.backup) {
  try { parentPort.postMessage(build(workerData.backup)); } catch (err) { parentPort.postMessage({ error: err.message }); }
}

module.exports = { MEDIA_DIRS, DB_ENTRY, sha256, safeEntryName };
