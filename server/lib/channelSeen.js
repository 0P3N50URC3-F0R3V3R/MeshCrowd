'use strict';

// "Seen by" in channels: on while no more people than the channel's limit can see it. `seen_since_id`
// is NULL while off and, each time it switches on, the newest message id at that moment — so nothing
// sent before (or while it was off) is ever marked.
const { db } = require('../db');
const { PERMISSIONS, has } = require('./permissions');
const { getChannelPermissionBitsBulk } = require('./channelAccess');

const LIMITS = [0, 5, 10, 15, 20, 25];
const TYPES = new Set(['public', 'private', 'announcement', 'readonly']);

function viewerIds(channel) {
  const ids = db.prepare('SELECT sm.user_id AS id FROM server_members sm JOIN users u ON u.id = sm.user_id WHERE sm.server_id = ? AND u.is_bot = 0')
    .all(channel.server_id).map((r) => r.id);
  const bits = getChannelPermissionBitsBulk(channel, ids);
  return ids.filter((id) => has(bits.get(id), PERMISSIONS.VIEW_CHANNEL));
}

// Brings the stored on/off state up to date. Returns the viewers while on, else null, and whether it flipped.
function sync(channel) {
  const viewers = channel.seen_limit > 0 && TYPES.has(channel.type) ? viewerIds(channel) : null;
  const active = !!viewers && viewers.length <= channel.seen_limit;
  const was = channel.seen_since_id !== null;
  if (active !== was) {
    channel.seen_since_id = active ? db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM messages').get().id : null;
    db.prepare('UPDATE channels SET seen_since_id = ? WHERE id = ?').run(channel.seen_since_id, channel.id);
  }
  return { viewers: active ? viewers : null, changed: active !== was };
}

function syncServer(serverId) {
  return db.prepare('SELECT * FROM channels WHERE server_id = ? AND (seen_limit > 0 OR seen_since_id IS NOT NULL)').all(serverId)
    .map((channel) => ({ channel, ...sync(channel) }))
    .filter((r) => r.changed);
}

// Everyone who can see the channel and has read at least one message since it switched on.
function readers(channel, viewers) {
  const rows = db.prepare(
    "SELECT user_id AS userId, COALESCE(seen_id, last_read_message_id) AS lastReadMessageId FROM read_state WHERE scope_type = 'channel' AND scope_id = ?"
  ).all(channel.id);
  const visible = new Set(viewers);
  return rows.filter((r) => visible.has(r.userId) && r.lastReadMessageId > channel.seen_since_id);
}

module.exports = { LIMITS, TYPES, sync, syncServer, readers };
