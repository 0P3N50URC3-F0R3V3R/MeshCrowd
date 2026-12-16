'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { PassThrough } = require('node:stream');
const { db, DATA_DIR } = require('../db');
const { seal, open } = require('./atRest');
const { isSealedFile, plainSize, readSealedRange, sealBufferTo } = require('./fileSeal');

const COVER_SUFFIX = '.cover.jpg';
const COVER_SIDE = 256;
const MAX_RAW_COVER = 512 * 1024;
const MAX_PICTURE = 8 * 1024 * 1024;
const TEXT_LIMIT = 200;
const BY_EXT = { '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const BUNDLED = path.join(__dirname, '..', '..', 'runtime', 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const SWEEP_DELAY_MS = 30000;
const SWEEP_EVERY_MS = 15000;
const EMIT_WINDOW_MS = 10 * 60 * 1000;

const isDmRow = (row) => row.file_path.startsWith('/uploads/attachments/dm-');
// DM files are stored as <random>.bin, so the extension comes from the (sealed) original name.
const extOf = (row) => path.extname((isDmRow(row) && open(row.file_name)) || row.file_path).toLowerCase();
const diskPath = (filePath) => path.join(DATA_DIR, filePath.replace(/^\/uploads\//, ''));

function isScannable(row) {
  if (row.voice_ms) return false;
  const mime = String(row.mime_type || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  return (mime === 'application/octet-stream' || !mime) && Object.hasOwn(BY_EXT, extOf(row));
}

function cleanText(value) {
  const text = String(value || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, TEXT_LIMIT);
  return text || null;
}

let library = null;
const loadLibrary = () => library || (library = import('music-metadata'));

async function readTags(disk, row) {
  const mm = await loadLibrary();
  if (!isSealedFile(disk)) return mm.parseFile(disk);
  const size = plainSize(disk);
  // The parser needs a byte stream; readSealedRange yields an object-mode one.
  const source = readSealedRange(disk, 0, size - 1);
  const stream = new PassThrough();
  source.on('error', (err) => stream.destroy(err)).pipe(stream);
  try {
    return await mm.parseStream(stream, { mimeType: BY_EXT[extOf(row)] || row.mime_type, size });
  } finally { source.destroy(); stream.destroy(); }
}

const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47;

// Pictures go through pipes so a DM cover never sits on disk unsealed. The demuxer is chosen from the
// magic bytes: left to probe, ffmpeg would follow whatever format the tag smuggled in.
function shrink(buf) {
  return new Promise((resolve) => {
    const bin = fs.existsSync(BUNDLED) ? BUNDLED : 'ffmpeg';
    const child = execFile(bin, ['-v', 'error', '-protocol_whitelist', 'pipe', '-f', isJpeg(buf) ? 'jpeg_pipe' : 'png_pipe', '-i', 'pipe:0', '-frames:v', '1',
      '-vf', `scale='min(${COVER_SIDE},iw)':'min(${COVER_SIDE},ih)':force_original_aspect_ratio=decrease`, '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '5', 'pipe:1'],
    { encoding: 'buffer', maxBuffer: 4 * 1024 * 1024, timeout: 15000, windowsHide: true }, (err, stdout) => resolve(!err && stdout.length ? stdout : null));
    child.stdin.on('error', () => {});
    child.stdin.end(buf);
  });
}

async function storeCover(disk, picture) {
  if (!picture) return false;
  const buf = Buffer.from(picture.data);
  if (buf.length > MAX_PICTURE || !(isJpeg(buf) || isPng(buf))) return false;
  const out = (await shrink(buf)) || (buf.length <= MAX_RAW_COVER ? buf : null);
  if (!out) return false;
  if (isSealedFile(disk)) await sealBufferTo(out, disk + COVER_SUFFIX);
  else fs.writeFileSync(disk + COVER_SUFFIX, out);
  return true;
}

async function scan(row) {
  if (!isScannable(row)) return false;
  const disk = diskPath(row.file_path);
  if (!fs.existsSync(disk)) {
    db.prepare('UPDATE attachments SET audio_scanned = 1 WHERE id = ?').run(row.id);
    return true;
  }
  let title = null; let artist = null; let ms = null; let cover = false; let mime = row.mime_type;
  try {
    const { common, format } = await readTags(disk, row);
    title = cleanText(common.title);
    artist = cleanText(common.artist);
    if (format.duration > 0) ms = Math.round(format.duration * 1000);
    cover = await storeCover(disk, common.picture?.[0]);
    if (!String(mime).startsWith('audio/') && format.container) mime = BY_EXT[extOf(row)];
  } catch { /* unreadable tags: the card falls back to the file name */ }
  const isDm = isDmRow(row);
  const info = db.prepare('UPDATE attachments SET audio_title = ?, audio_artist = ?, audio_ms = ?, audio_cover = ?, mime_type = ?, audio_scanned = 1 WHERE id = ?')
    .run(title && isDm ? seal(title) : title, artist && isDm ? seal(artist) : artist, ms, cover ? 1 : 0, mime, row.id);
  // Deleted while we were reading: do not leave its cover behind.
  if (!info.changes) unlinkCover(disk);
  return true;
}

const pending = new Map();
function scanAttachment(row) {
  if (!pending.has(row.id)) pending.set(row.id, scan(row).finally(() => pending.delete(row.id)));
  return pending.get(row.id);
}

// Told about a message whose tags arrived after it had already been sent out.
let notify = () => {};
const setNotifier = (fn) => { notify = fn; };
const notifyMessage = (id) => {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  if (msg) notify(msg);
};

async function scanMessage(messageId, timeoutMs = 4000) {
  const rows = db.prepare('SELECT * FROM attachments WHERE message_id = ? AND audio_scanned = 0').all(messageId);
  if (!rows.some(isScannable)) return;
  let timer;
  let late = false;
  const scans = (async () => { for (const row of rows) await scanAttachment(row); })().catch(() => {});
  await Promise.race([scans, new Promise((resolve) => { timer = setTimeout(() => { late = true; resolve(); }, timeoutMs); })]);
  clearTimeout(timer);
  // The sweep never sees these rows again once they are scanned, so the update has to come from here.
  if (late) scans.then(() => notifyMessage(messageId)).catch((err) => console.error('[audio] update failed:', err.message));
}

const SWEEP_SQL = `SELECT * FROM attachments WHERE audio_scanned = 0 AND voice_ms IS NULL
  AND (mime_type LIKE 'audio/%' OR ((mime_type = 'application/octet-stream' OR mime_type IS NULL)
    AND (file_path LIKE '%.mp3' OR file_path LIKE '%.ogg' OR file_path LIKE '%.wav' OR file_path LIKE '%.flac' OR file_path LIKE '%.bin')))
  ORDER BY id DESC LIMIT ?`;

async function sweep(limit = 5) {
  const ids = new Set();
  for (const row of db.prepare(SWEEP_SQL).all(limit)) {
    if (await scanAttachment(row)) ids.add(row.message_id);
    // A generic DM file that turns out not to be music must not come back on every pass.
    else db.prepare('UPDATE attachments SET audio_scanned = 1 WHERE id = ?').run(row.id);
  }
  return [...ids];
}

function audioInfo(row) {
  if (!row.audio_scanned || row.voice_ms || !String(row.mime_type || '').startsWith('audio/')) return null;
  return {
    title: row.audio_title ? open(row.audio_title) : null,
    artist: row.audio_artist ? open(row.audio_artist) : null,
    durationMs: row.audio_ms || null,
    coverUrl: row.audio_cover ? row.file_path + COVER_SUFFIX : null,
  };
}

function unlinkCover(absPath) {
  try { fs.unlinkSync(absPath + COVER_SUFFIX); } catch { /* most attachments have none */ }
}

// Picks up what no upload route scanned: old uploads, federated copies, bot files. `onUpdate` is told
// about recent messages so open clients can fill the card in.
function startAudioWorker(onUpdate) {
  setNotifier(onUpdate);
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      for (const id of await sweep()) {
        const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
        if (msg && Date.now() - Date.parse(`${msg.created_at.replace(' ', 'T').replace(/Z$/, '')}Z`) < EMIT_WINDOW_MS) onUpdate(msg);
      }
    } catch (err) { console.error('[audio] sweep failed:', err.message); }
    busy = false;
  };
  setTimeout(() => { tick(); setInterval(tick, SWEEP_EVERY_MS).unref(); }, SWEEP_DELAY_MS).unref();
}

module.exports = { COVER_SUFFIX, setNotifier, scanAttachment, scanMessage, sweep, audioInfo, unlinkCover, startAudioWorker };
