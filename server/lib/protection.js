'use strict';

// Owner-controlled channel protection switches. A deterrent against casual leaks, not secrecy.
// web/js/protection.mjs mirrors these bits.
const { db } = require('../db');

const PROTECT = Object.freeze({
  capture: 1, notifyText: 2, copy: 4, download: 8, downloadAll: 16, outside: 32, watermark: 64, appOnly: 128,
});
const ALL_FLAGS = 255;
const SUPPORTED_TYPES = new Set(['public', 'private', 'announcement', 'readonly', 'forum', 'notes']);
const PROTECTED_TEXT = 'Protected message';

function normalizeFlags(value) {
  const n = Number(value);
  const flags = Number.isInteger(n) && n > 0 ? n & ALL_FLAGS : 0;
  return flags & PROTECT.download ? flags : flags & ~PROTECT.downloadAll;
}

function flagsForScope(scopeType, scopeId) {
  if (scopeType !== 'channel' && scopeType !== 'thread') return 0;
  const row = scopeType === 'channel'
    ? db.prepare('SELECT protect_flags FROM channels WHERE id = ?').get(scopeId)
    : db.prepare('SELECT c.protect_flags FROM threads t JOIN channels c ON c.id = t.channel_id WHERE t.id = ?').get(scopeId);
  return row ? row.protect_flags : 0;
}

// Rebuilt from a whitelist so a field added to serialized messages later cannot leak through.
function redactMessage(message) {
  return {
    id: message.id, scopeType: message.scopeType, scopeId: message.scopeId, author: message.author, createdAt: message.createdAt,
    content: PROTECTED_TEXT, protected: true, attachments: [], reactions: [], sticker: null,
  };
}

// Applied to a notification on its way out only: grid rules and mention detection still see the original.
function protectNotification(payload) {
  const flags = flagsForScope(payload.scopeType, payload.scopeId);
  if (!flags) return payload;
  const out = { ...payload, protectFlags: flags };
  if (flags & PROTECT.notifyText) {
    out.message = redactMessage(payload.message);
    if (payload.threadTitle !== undefined) out.threadTitle = PROTECTED_TEXT;
  }
  return out;
}

module.exports = { PROTECT, SUPPORTED_TYPES, PROTECTED_TEXT, normalizeFlags, flagsForScope, redactMessage, protectNotification };
