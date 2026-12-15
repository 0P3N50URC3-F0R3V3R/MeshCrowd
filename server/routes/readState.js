'use strict';

const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { has, PERMISSIONS } = require('../lib/permissions');
const { getChannelPermissionBits } = require('../lib/channelAccess');
const { broadcastToDm, notifyUserIds } = require('../socket/hub');
const channelSeen = require('../lib/channelSeen');
const { toPublicUser } = require('../lib/publicUser');
const pinSeen = require('../lib/pinSeen');
const { unreadThreads } = require('../lib/threadUnread');
const { isInvisible } = require('../lib/invisible');
const pushEndpoints = require('../lib/pushEndpoints');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT scope_type, scope_id, last_read_message_id FROM read_state WHERE user_id = ?').all(req.user.id);
  res.json({
    state: rows.map((r) => ({ scopeType: r.scope_type, scopeId: r.scope_id, lastReadMessageId: r.last_read_message_id })),
    pinsUnseen: pinSeen.unseenPins(req.user.id),
    threadsUnread: unreadThreads(req.user.id),
  });
});

router.put('/pins/:scopeType/:scopeId', (req, res) => {
  const scopeId = Number(req.params.scopeId);
  const { scopeType } = req.params;
  if (!pinSeen.SCOPES.includes(scopeType) || !Number.isInteger(scopeId)) return res.status(400).json({ error: 'invalid scope' });
  if (!pinSeen.canView(scopeType, scopeId, req.user.id)) return res.status(403).json({ error: 'not allowed to view this' });
  res.json({ seenAt: pinSeen.markSeen(req.user.id, scopeType, scopeId) });
});

router.get('/seen/:channelId', (req, res) => {
  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(Number(req.params.channelId));
  if (!channel || !has(getChannelPermissionBits(channel, req.user.id), PERMISSIONS.VIEW_CHANNEL)) {
    return res.status(403).json({ error: 'no access to this channel' });
  }
  const { viewers } = channelSeen.sync(channel);
  if (!viewers) return res.json({ since: null, readers: [] });
  const user = db.prepare('SELECT * FROM users WHERE id = ?');
  res.json({ since: channel.seen_since_id, readers: channelSeen.readers(channel, viewers).map((r) => ({ ...r, user: toPublicUser(user.get(r.userId), {}) })) });
});

router.put('/:scopeType/:scopeId', (req, res) => {
  const { scopeType } = req.params;
  const scopeId = Number(req.params.scopeId);
  const messageId = Number(req.body?.messageId);
  if (!['channel', 'dm', 'thread'].includes(scopeType) || !Number.isInteger(scopeId) || !Number.isInteger(messageId) || messageId < 0) {
    return res.status(400).json({ error: 'invalid read-state update' });
  }

  let channel;
  if (scopeType === 'channel') {
    channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(scopeId);
    if (!channel || !has(getChannelPermissionBits(channel, req.user.id), PERMISSIONS.VIEW_CHANNEL)) {
      return res.status(403).json({ error: 'no access to this channel' });
    }
  } else if (scopeType === 'thread') {
    if (!pinSeen.canView('thread', scopeId, req.user.id)) return res.status(403).json({ error: 'no access to this thread' });
  } else {
    const member = db.prepare('SELECT 1 FROM dm_members WHERE dm_channel_id = ? AND user_id = ?').get(scopeId, req.user.id);
    if (!member) return res.status(403).json({ error: 'not a member of this conversation' });
  }

  // `force` lets "mark as unread" move the pointer backwards; everything else only advances it.
  const force = req.body?.force === true;
  // `seen_id` is what other people see as "read": it stops advancing while the reader is invisible,
  // so going visible again never reveals what was read in the meantime.
  const hidden = scopeType !== 'thread' && isInvisible(req.user.id);
  const newLast = 'CASE WHEN ? THEN excluded.last_read_message_id ELSE MAX(last_read_message_id, excluded.last_read_message_id) END';
  db.prepare(
    `INSERT INTO read_state (user_id, scope_type, scope_id, last_read_message_id, seen_id, updated_at)
     VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
     ON CONFLICT(user_id, scope_type, scope_id) DO UPDATE SET
       seen_id = CASE WHEN ? THEN COALESCE(seen_id, last_read_message_id) ELSE ${newLast} END,
       last_read_message_id = ${newLast},
       updated_at = excluded.updated_at`
  ).run(req.user.id, scopeType, scopeId, messageId, hidden ? 0 : messageId, hidden ? 1 : 0, force ? 1 : 0, force ? 1 : 0);

  // Live "Seen" markers: always in DMs, in a channel only while "seen by" is switched on there.
  if (scopeType === 'dm' && !hidden) {
    broadcastToDm(scopeId, { type: 'dm_read', dmId: scopeId, userId: req.user.id, messageId });
  } else if (channel && channel.seen_since_id !== null && !hidden) {
    // Only while on, so a channel over its limit costs a read nothing; membership events switch it back.
    const { viewers } = channelSeen.sync(channel);
    if (viewers) notifyUserIds(viewers, { type: 'channel_read', channelId: channel.id, userId: req.user.id, messageId });
  }
  // The reader's other devices drop their own popups/badges; DMs already reach them through dm_read.
  if (!force && !(scopeType === 'dm' && !hidden)) notifyUserIds([req.user.id], { type: 'read_sync', scopeType, scopeId, messageId });
  // A phone that already announced something from this scope should take it down: wake it (coalesced) for a poll.
  const announced = !force && (scopeType === 'thread'
    ? db.prepare("SELECT 1 FROM notifications_outbox WHERE user_id = ? AND kind IS NULL AND scope_type = 'channel' LIMIT 1").get(req.user.id)
    : db.prepare('SELECT 1 FROM notifications_outbox WHERE user_id = ? AND scope_type = ? AND scope_id = ? LIMIT 1').get(req.user.id, scopeType, scopeId));
  if (announced) pushEndpoints.wake(req.user.id);
  res.json({ ok: true });
});

module.exports = router;
