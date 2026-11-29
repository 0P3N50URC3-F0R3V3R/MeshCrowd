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

// One row per Notes channel holding data of this user, whether or not they are still a member of its server.
const USAGE_SQL = `
  SELECT channel_id, SUM(bytes) AS bytes, SUM(notes) AS notes FROM (
    SELECT channel_id, LENGTH(nonce) + LENGTH(ciphertext) AS bytes, 1 AS notes FROM note_entries WHERE user_id = ?
    UNION ALL
    SELECT channel_id, size AS bytes, 0 AS notes FROM note_files WHERE user_id = ?
  ) GROUP BY channel_id`;

function usedBytes(userId) {
  return db.prepare(`SELECT COALESCE(SUM(bytes), 0) AS s FROM (${USAGE_SQL})`).get(userId, userId).s;
}

function breakdown(userId) {
  return db.prepare(`
    SELECT u.channel_id, u.bytes, u.notes, c.name AS channel_name, s.id AS server_id, s.name AS server_name,
           EXISTS(SELECT 1 FROM server_members m WHERE m.server_id = s.id AND m.user_id = ?) AS member
    FROM (${USAGE_SQL}) u JOIN channels c ON c.id = u.channel_id JOIN servers s ON s.id = c.server_id
    ORDER BY u.bytes DESC, u.channel_id`).all(userId, userId, userId).map((r) => ({
    channelId: r.channel_id, channelName: r.channel_name, serverId: r.server_id, serverName: r.server_name,
    bytes: r.bytes, notes: r.notes, member: !!r.member,
  }));
}

function purgeChannel(userId, channelId) {
  unlinkNoteFiles(db.prepare('SELECT id FROM note_files WHERE user_id = ? AND channel_id = ?').all(userId, channelId).map((r) => r.id));
  db.prepare('DELETE FROM note_entries WHERE user_id = ? AND channel_id = ?').run(userId, channelId);
}

// A change that adds nothing is always allowed, so an over-quota user can still shrink their notes.
const fits = (userId, addedBytes) => addedBytes <= 0 || usedBytes(userId) + addedBytes <= limitBytes(userId);

module.exports = { MAX_QUOTA_MB, defaultQuotaMb, limitBytes, usedBytes, breakdown, purgeChannel, fits };
