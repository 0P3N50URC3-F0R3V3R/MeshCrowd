'use strict';

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const multer = require('multer');
const { db, DATA_DIR } = require('../db');

const EMOJI_NAME_RE = /^[a-zA-Z0-9_]{2,32}$/;
// An emoji keeps its real extension: GIF and animated WebP need it to actually animate, and the
// served Content-Type is decided by extension, not the bytes underneath. A still or animated PNG
// both stay .png.
const EMOJI_EXT = { 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/jpeg': '.jpg' };
const EMOJI_ALLOWED = new Set(['image/png', 'image/apng', 'image/jpeg', 'image/gif', 'image/webp']);

const uploadEmoji = multer({
  storage: multer.diskStorage({
    destination: path.join(DATA_DIR, 'emoji'),
    filename: (req, file, cb) => cb(null, `${crypto.randomBytes(10).toString('hex')}${EMOJI_EXT[file.mimetype] || '.png'}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, EMOJI_ALLOWED.has(file.mimetype)),
});

function createEmoji({ serverId, name, file, userId }) {
  if (!file) return { status: 400, error: 'image file required' };
  if (!EMOJI_NAME_RE.test(String(name || ''))) {
    fs.unlink(file.path, () => {});
    return { status: 400, error: 'name must be 2-32 chars: letters, numbers, underscore' };
  }
  const existing = db.prepare('SELECT id FROM custom_emoji WHERE server_id IS ? AND name = ? COLLATE NOCASE').get(serverId, name);
  if (existing) {
    fs.unlink(file.path, () => {});
    return { status: 409, error: 'an emoji with that name already exists on this server' };
  }
  const info = db.prepare('INSERT INTO custom_emoji (server_id, name, image_path, created_by) VALUES (?, ?, ?, ?)')
    .run(serverId, name, `/uploads/emoji/${file.filename}`, userId || null);
  return { emoji: db.prepare('SELECT * FROM custom_emoji WHERE id = ?').get(info.lastInsertRowid) };
}

function deleteEmoji(serverId, emojiId) {
  const emoji = db.prepare('SELECT * FROM custom_emoji WHERE id = ? AND server_id IS ?').get(emojiId, serverId);
  if (!emoji) return null;
  db.prepare('DELETE FROM custom_emoji WHERE id = ?').run(emoji.id);
  fs.unlink(path.join(DATA_DIR, 'emoji', path.basename(emoji.image_path)), () => {});
  return emoji;
}

module.exports = { uploadEmoji, createEmoji, deleteEmoji };
