'use strict';

const express = require('express');
const { isRestricted } = require('../lib/restrictions');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { db, DATA_DIR } = require('../db');
const { usableOnServer } = require('../lib/assets');
const { requireAuth } = require('../middleware/auth');
const { PERMISSIONS, SITE_PERMISSIONS, has, hasSite } = require('../lib/permissions');
const { getChannelPermissionBits } = require('../lib/channelAccess');
const { listMessages, serializeMessage, canEditOthersMessage } = require('../lib/messages');
const { toPublicUser } = require('../lib/publicUser');
const { broadcastToChannel } = require('../socket/hub');
const { parseMentions, notifyChannelMessage, notifyThreadStarted } = require('../lib/notifications');
const { onMessageCreated } = require('../lib/bots/events');
const automod = require('../lib/automod');
const voiceMessages = require('../lib/voiceMessages');
const { load: loadConfig } = require('../lib/config');
const { sanitizeFilename, liveUpload, fixUtf8Filename, rejectOversizedFiles } = require('../lib/uploads');
const { getMemberTimeout } = require('../lib/moderation');
const { nsfwBlock } = require('../lib/ageGate');
const { verificationBlock } = require('../lib/verification');
const { logAudit } = require('../lib/auditLog');
const { maybeFetchAndAttachEmbed } = require('../lib/linkPreview');
const { wipeScope } = require('../lib/prune');
const { readContent } = require('../lib/messageLimits');
const { afterResponse } = require('../lib/deferred');
const { scanMessage } = require('../lib/audioMeta');

const router = express.Router({ mergeParams: true });
const config = loadConfig();

function loadChannel(req, res, next) {
  const channel = db.prepare('SELECT * FROM channels WHERE id = ? AND server_id = ?').get(req.params.channelId, req.params.id);
  if (!channel) return res.status(404).json({ error: 'channel not found' });
  req.channel = channel;
  next();
}

function requireChannelPerm(flag) {
  return (req, res, next) => {
    const bits = getChannelPermissionBits(req.channel, req.user.id);
    if (!has(bits, flag) || !has(bits, PERMISSIONS.VIEW_CHANNEL)) {
      return res.status(403).json({ error: 'missing permission' });
    }
    next();
  };
}

function loadThread(req, res, next) {
  const thread = db.prepare('SELECT * FROM threads WHERE id = ? AND channel_id = ?').get(req.params.threadId, req.channel.id);
  if (!thread) return res.status(404).json({ error: 'thread not found' });
  req.thread = thread;
  next();
}

function shapeThread(row) {
  const messageCount = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE scope_type = ? AND scope_id = ?').get('thread', row.id).c;
  const lastMessage = db.prepare('SELECT created_at FROM messages WHERE scope_type = ? AND scope_id = ? ORDER BY id DESC LIMIT 1').get('thread', row.id);
  const creator = db.prepare('SELECT * FROM users WHERE id = ?').get(row.created_by);
  const first = db.prepare('SELECT m.id, m.content, m.author_id, u.display_name AS author FROM messages m JOIN users u ON u.id = m.author_id WHERE m.scope_type = ? AND m.scope_id = ? ORDER BY m.id ASC LIMIT 1').get('thread', row.id);
  let thumbnail = null; let reactionCount = 0; let topEmoji = null;
  if (first) {
    thumbnail = db.prepare("SELECT file_path FROM attachments WHERE message_id = ? AND mime_type LIKE 'image/%' ORDER BY id ASC LIMIT 1").get(first.id)?.file_path || null;
    const top = db.prepare('SELECT emoji, COUNT(*) AS n FROM message_reactions WHERE message_id = ? GROUP BY emoji ORDER BY n DESC, MIN(created_at) ASC').all(first.id);
    reactionCount = top.reduce((sum, x) => sum + x.n, 0);
    topEmoji = top[0]?.emoji || null;
  }
  return {
    id: row.id,
    preview: first ? { author: first.author, authorId: first.author_id, content: String(first.content || '').slice(0, 200) } : null,
    thumbnail,
    reactionCount,
    topEmoji,
    channelId: row.channel_id,
    parentMessageId: row.parent_message_id,
    title: row.title,
    createdBy: toPublicUser(creator, {}),
    // The thread's own custom icon, set via POST /:threadId/icon — the creator's avatar is only
    // ever a client-side rendering fallback (see forum.js) when this is null, never stored here.
    iconPath: row.icon_path,
    archived: !!row.archived,
    pinned: !!row.pinned,
    createdAt: row.created_at,
    messageCount,
    lastMessageAt: lastMessage ? lastMessage.created_at : row.created_at,
  };
}

function canManageThread(req) {
  return req.thread.created_by === req.user.id || has(getChannelPermissionBits(req.channel, req.user.id), PERMISSIONS.MANAGE_CHANNELS);
}

function canDeleteThread(req) {
  if (canManageThread(req) || hasSite(req.sitePermissions || 0, SITE_PERMISSIONS.DELETE_ANY_MESSAGE)) return true;
  return has(getChannelPermissionBits(req.channel, req.user.id), PERMISSIONS.MANAGE_MESSAGES);
}

router.use(requireAuth, loadChannel, requireChannelPerm(PERMISSIONS.VIEW_CHANNEL));

router.get('/', (req, res) => {
  const threads = db.prepare('SELECT * FROM threads WHERE channel_id = ? ORDER BY id DESC').all(req.channel.id).map(shapeThread);
  threads.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
  res.json({ threads });
});

function blockIfTimedOut(req, res, next) {
  const timeoutUntil = getMemberTimeout(req.channel.server_id, req.user.id);
  if (timeoutUntil) return res.status(403).json({ error: 'you are timed out in this server', timeoutUntil });
  const gate = nsfwBlock(req.channel, req.user.id) || verificationBlock(req.channel.server_id, req.user.id);
  if (gate) return res.status(gate.status).json(gate.body);
  next();
}

router.post('/', requireChannelPerm(PERMISSIONS.SEND_MESSAGES), blockIfTimedOut, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 100);
  const read = readContent(req.body?.content, { trim: true });
  if (read.status) return res.status(read.status).json(read.body);
  const { content } = read;
  if (!title) return res.status(400).json({ error: 'title required' });
  if (!content) return res.status(400).json({ error: 'the first message cannot be empty' });

  let parentMessageId = null; let parentMessage = null;
  if (req.body?.parentMessageId !== undefined && req.body?.parentMessageId !== null) {
    const parent = db.prepare('SELECT * FROM messages WHERE id = ? AND scope_type = ? AND scope_id = ?')
      .get(Number(req.body.parentMessageId), 'channel', req.channel.id);
    if (!parent) return res.status(404).json({ error: 'parent message not found in this channel' });
    parentMessageId = parent.id; parentMessage = parent;
  }

  const info = db.prepare('INSERT INTO threads (channel_id, parent_message_id, title, created_by) VALUES (?, ?, ?, ?)')
    .run(req.channel.id, parentMessageId, title, req.user.id);
  const threadId = info.lastInsertRowid;

  const msgInfo = db.prepare('INSERT INTO messages (scope_type, scope_id, author_id, content) VALUES (?, ?, ?, ?)')
    .run('thread', threadId, req.user.id, content);
  const message = serializeMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(msgInfo.lastInsertRowid));

  const thread = shapeThread(db.prepare('SELECT * FROM threads WHERE id = ?').get(threadId));
  // message first: viewers bump a listed post's count on message_create, so thread_create (which
  // already counts the opening message) must land after it or the count shows 2.
  broadcastToChannel(req.channel, { type: 'message_create', message, channelId: req.channel.id });
  broadcastToChannel(req.channel, { type: 'thread_create', channelId: req.channel.id, thread });
  maybeFetchAndAttachEmbed(message, (payload) => broadcastToChannel(req.channel, payload)).catch(() => {});
  if (parentMessage) notifyThreadStarted(req.channel, thread, parentMessage, message, { id: req.user.id, displayName: req.user.display_name });
  res.status(201).json({ thread, message });

  if (!parentMessage) {
    afterResponse('thread-post', () => {
      const candidateUsers = db.prepare(
        `SELECT u.id, u.username FROM server_members sm JOIN users u ON u.id = sm.user_id WHERE sm.server_id = ?`
      ).all(req.channel.server_id);
      const roles = db.prepare('SELECT id, name FROM roles WHERE server_id = ?').all(req.channel.server_id);
      notifyChannelMessage(req.channel, message, parseMentions(`${title}\n${content}`, { candidateUsers, roles }));
    });
  }
});

router.patch('/:threadId', loadThread, (req, res) => {
  const wantsPin = req.body?.pinned !== undefined;
  const wantsRewrite = req.body?.title !== undefined || req.body?.content !== undefined;
  const wantsArchive = req.body?.archived !== undefined;
  if (wantsPin && !has(getChannelPermissionBits(req.channel, req.user.id), PERMISSIONS.MANAGE_MESSAGES)) {
    return res.status(403).json({ error: 'missing permission' });
  }
  const isCreator = req.thread.created_by === req.user.id;
  if (wantsRewrite && !isCreator && !canEditOthersMessage('thread', req.channel, req.user.id, req.sitePermissions)) {
    return res.status(403).json({ error: 'only the author can edit this post' });
  }
  if (wantsArchive && !canManageThread(req)) return res.status(403).json({ error: 'missing permission' });

  let title = null; let content = null;
  if (req.body?.title !== undefined) {
    title = String(req.body.title).trim().slice(0, 100);
    if (!title) return res.status(400).json({ error: 'title required' });
  }
  if (req.body?.content !== undefined) {
    const read = readContent(req.body.content, { trim: true });
    if (read.status) return res.status(read.status).json(read.body);
    content = read.content;
    if (!content) return res.status(400).json({ error: 'the first message cannot be empty' });
  }

  const updates = []; const params = [];
  if (wantsPin) { updates.push('pinned = ?'); params.push(req.body.pinned ? 1 : 0); }
  if (title !== null) { updates.push('title = ?'); params.push(title); }
  if (wantsArchive) { updates.push('archived = ?'); params.push(req.body.archived ? 1 : 0); }
  if (updates.length) {
    params.push(req.thread.id);
    db.prepare(`UPDATE threads SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }
  let edited = null;
  if (content !== null) {
    const first = db.prepare('SELECT id FROM messages WHERE scope_type = ? AND scope_id = ? ORDER BY id ASC LIMIT 1').get('thread', req.thread.id);
    if (first) {
      db.prepare("UPDATE messages SET content = ?, edited_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), edited_by = ? WHERE id = ?").run(content, isCreator ? null : req.user.id, first.id);
      edited = serializeMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(first.id));
    }
  }
  const thread = shapeThread(db.prepare('SELECT * FROM threads WHERE id = ?').get(req.thread.id));
  if (edited) broadcastToChannel(req.channel, { type: 'message_update', message: edited });
  broadcastToChannel(req.channel, { type: 'thread_update', channelId: req.channel.id, thread });
  res.json({ thread });
});

router.delete('/:threadId', loadThread, (req, res) => {
  if (!canDeleteThread(req)) return res.status(403).json({ error: 'missing permission' });
  wipeScope('thread', req.thread.id);
  if (req.thread.icon_path) {
    try { require('node:fs').unlinkSync(path.join(DATA_DIR, 'threadicons', path.basename(req.thread.icon_path))); } catch { /* already gone */ }
  }
  db.prepare('DELETE FROM threads WHERE id = ?').run(req.thread.id);
  logAudit(req.channel.server_id, req.user.id, 'thread_delete', 'channel', req.channel.id, { title: req.thread.title });
  broadcastToChannel(req.channel, { type: 'thread_delete', channelId: req.channel.id, threadId: req.thread.id });
  res.json({ ok: true });
});

router.get('/:threadId', loadThread, (req, res) => {
  const first = db.prepare('SELECT content FROM messages WHERE scope_type = ? AND scope_id = ? ORDER BY id ASC LIMIT 1').get('thread', req.thread.id);
  res.json({ thread: shapeThread(req.thread), openingContent: first ? first.content : '' });
});

const ICON_ALLOWED = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const threadIconUpload = multer({
  storage: multer.diskStorage({
    destination: path.join(DATA_DIR, 'threadicons'),
    filename: (req, file, cb) => cb(null, `${req.params.threadId}-${crypto.randomBytes(6).toString('hex')}.png`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, ICON_ALLOWED.has(file.mimetype)),
});

function requireThreadManage(req, res, next) {
  if (!canManageThread(req)) return res.status(403).json({ error: 'missing permission' });
  next();
}

router.post('/:threadId/icon', loadThread, requireThreadManage, threadIconUpload.single('icon'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'icon file required' });
  const rel = `/uploads/threadicons/${req.file.filename}`;
  if (req.thread.icon_path) {
    try { require('node:fs').unlinkSync(path.join(DATA_DIR, 'threadicons', path.basename(req.thread.icon_path))); } catch { /* already gone */ }
  }
  db.prepare('UPDATE threads SET icon_path = ? WHERE id = ?').run(rel, req.thread.id);
  const thread = shapeThread(db.prepare('SELECT * FROM threads WHERE id = ?').get(req.thread.id));
  broadcastToChannel(req.channel, { type: 'thread_update', channelId: req.channel.id, thread });
  res.json({ thread });
});

router.get('/:threadId/messages', loadThread, (req, res) => {
  const gate = nsfwBlock(req.channel, req.user.id);
  if (gate) return res.status(gate.status).json(gate.body);
  const messages = listMessages('thread', req.thread.id, { before: req.query.before, after: req.query.after, limit: req.query.limit, around: req.query.around });
  res.json({ messages });
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(DATA_DIR, 'attachments', `thread-${req.thread.id}`);
    require('node:fs').mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${crypto.randomBytes(8).toString('hex')}-${sanitizeFilename(file.originalname)}`),
});
const upload = liveUpload({ storage });

router.post('/:threadId/messages', loadThread, requireChannelPerm(PERMISSIONS.SEND_MESSAGES), blockIfTimedOut, upload.array('files', 5), (req, res, next) => {
  if (req.files?.length && rejectOversizedFiles(req, res)) return;
  if (req.thread.archived) return res.status(403).json({ error: 'this thread is archived' });
  const read = readContent(req.body?.content);
  if (read.status) { voiceMessages.discardFiles(req.files); return res.status(read.status).json(read.body); }
  const { content } = read;
  let stickerId = null;
  if (req.body?.stickerId) {
    if (isRestricted(req.channel.server_id, req.user.id, 'stickers')) return res.status(403).json({ error: 'stickers are restricted for you on this server' });
    const sticker = usableOnServer('stickers', req.body.stickerId, req.channel.server_id);
    if (!sticker) return res.status(400).json({ error: 'sticker not found on this server' });
    stickerId = sticker.id;
  }
  let soundId = null;
  if (req.body?.soundId) {
    const sound = usableOnServer('sounds', req.body.soundId, req.channel.server_id);
    if (!sound) return res.status(400).json({ error: 'sound not found on this server' });
    soundId = sound.id;
  }
  if (!content.trim() && (!req.files || req.files.length === 0) && !stickerId && !soundId) {
    return res.status(400).json({ error: 'message must have content, an attachment, a sticker, or a sound' });
  }
  if (req.files && req.files.length > 0 && !has(getChannelPermissionBits(req.channel, req.user.id), PERMISSIONS.ATTACH_FILES)) {
    return res.status(403).json({ error: 'missing permission: Attach Files' });
  }
  const blocked = automod.evaluate({ channel: req.channel, user: req.user, content });
  if (blocked) {
    for (const f of req.files || []) { try { require('node:fs').unlinkSync(f.path); } catch { /* already gone */ } }
    return res.status(403).json({ error: blocked.message, automod: true });
  }
  let voiceMs = null;
  try { voiceMs = voiceMessages.parseVoiceUpload(req.body, req.files); } catch (err) {
    voiceMessages.discardFiles(req.files);
    return res.status(err.status || 400).json({ error: err.message });
  }
  let replyToId = null;
  if (req.body?.replyToMessageId) {
    const parent = db.prepare('SELECT id FROM messages WHERE id = ? AND scope_type = ? AND scope_id = ?')
      .get(Number(req.body.replyToMessageId), 'thread', req.thread.id);
    if (parent) replyToId = parent.id;
  }
  const info = db.prepare('INSERT INTO messages (scope_type, scope_id, author_id, content, reply_to_message_id, sticker_id, sound_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('thread', req.thread.id, req.user.id, content, replyToId, stickerId, soundId);

  for (const f of req.files || []) {
    const rel = `/uploads/attachments/thread-${req.thread.id}/${f.filename}`;
    db.prepare('INSERT INTO attachments (message_id, file_path, file_name, mime_type, size_bytes, voice_ms) VALUES (?, ?, ?, ?, ?, ?)')
      .run(info.lastInsertRowid, rel, f.originalname, voiceMs ? voiceMessages.cleanMime(f.mimetype) : f.mimetype, f.size, voiceMs);
  }

  const respond = () => {
    const message = serializeMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid));
    broadcastToChannel(req.channel, { type: 'message_create', message, channelId: req.channel.id });
    maybeFetchAndAttachEmbed(message, (payload) => broadcastToChannel(req.channel, payload)).catch(() => {});

    res.status(201).json({ message });

    afterResponse('thread-message', () => {
      const candidateUsers = db.prepare(
        `SELECT u.id, u.username FROM server_members sm JOIN users u ON u.id = sm.user_id WHERE sm.server_id = ?`
      ).all(req.channel.server_id);
      const roles = db.prepare('SELECT id, name FROM roles WHERE server_id = ?').all(req.channel.server_id);
      const mentions = parseMentions(content, { candidateUsers, roles });
      notifyChannelMessage(req.channel, message, mentions);
      return onMessageCreated(message);
    });
  };
  scanMessage(info.lastInsertRowid).then(respond).catch(next);
});

module.exports = router;
module.exports.shapeThread = shapeThread;
