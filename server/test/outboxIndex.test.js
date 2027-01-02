'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DISMESH_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-outbox-'));
const { db } = require('../db');

const plan = (sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail).join('; ');

// These run on every read and delete: they must not read rows (they hold whole messages) from a slow disk.
test('the "was this scope announced" checks are answered from an index alone', () => {
  assert.match(plan("SELECT 1 FROM notifications_outbox WHERE user_id = 1 AND scope_type = 'dm' AND scope_id = 1 LIMIT 1"),
    /USING COVERING INDEX idx_notifications_outbox_scope \(scope_type=\? AND scope_id=\? AND user_id=\?\)/);
  assert.match(plan("SELECT DISTINCT user_id FROM notifications_outbox WHERE scope_type = 'channel' AND scope_id = 1"),
    /USING COVERING INDEX \S+ \(scope_type=\? AND scope_id=\?\)/);
});

test('the poll and prune queries still walk a user rows in id order', () => {
  const poll = plan('SELECT id, message_json FROM notifications_outbox WHERE user_id = 1 AND id > 5 ORDER BY id ASC LIMIT 50');
  assert.match(poll, /idx_notifications_outbox_user \(user_id=\? AND id>\?\)/);
  assert.doesNotMatch(poll, /TEMP B-TREE/);
  assert.doesNotMatch(plan('SELECT id FROM notifications_outbox WHERE user_id = 1 ORDER BY id DESC LIMIT 1 OFFSET 199'), /TEMP B-TREE/);
});
