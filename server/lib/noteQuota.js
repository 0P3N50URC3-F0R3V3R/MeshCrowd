'use strict';

const { db } = require('../db');
const { load: loadConfig } = require('./config');
const { unlinkNoteFiles } = require('./noteFiles');

const MB = 1024 * 1024;
const MAX_QUOTA_MB = 1024 * 1024;

function defaultQuotaMb() {
  const mb = Number(loadConfig().notesQuotaMb);
  return Number.isFinite(mb) && mb >= 0 ? mb : 2048;
}

function limitBytes(userId) {
  const own = db.prepare('SELECT notes_quota_mb AS mb FROM users WHERE id = ?').get(userId)?.mb;
  return (own ?? defaultQuotaMb()) * MB;
}

function usedBytes(userId) {
  return db.prepare(`
    SELECT (SELECT COALESCE(SUM(LENGTH(nonce) + LENGTH(ciphertext)), 0) FROM note_entries WHERE user_id = ?)
         + (SELECT COALESCE(SUM(size), 0) FROM note_files WHERE user_id = ?) AS s`).get(userId, userId).s;
}

function purgeUser(userId) {
  unlinkNoteFiles(db.prepare('SELECT id FROM note_files WHERE user_id = ?').all(userId).map((r) => r.id));
  return db.prepare('DELETE FROM note_entries WHERE user_id = ?').run(userId).changes;
}

// A change that adds nothing is always allowed, so an over-quota user can still shrink their notes.
const fits = (userId, addedBytes) => addedBytes <= 0 || usedBytes(userId) + addedBytes <= limitBytes(userId);

module.exports = { MAX_QUOTA_MB, defaultQuotaMb, limitBytes, usedBytes, purgeUser, fits };
