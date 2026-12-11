'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-test-'));
process.env.DISMESH_DATA_DIR = tmpDir;

const { db, migrateGlobalNotes } = require('../db');

test.after(async () => {
  db.close();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('notes of former Notes channels survive the channels being removed', () => {
  db.exec(`
    DROP TABLE note_files;
    DROP TABLE note_entries;
    CREATE TABLE note_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, nonce TEXT NOT NULL, ciphertext TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), edited_at TEXT);
    CREATE INDEX idx_note_entries_owner ON note_entries(channel_id, user_id, id);
    CREATE TABLE note_files (id INTEGER PRIMARY KEY AUTOINCREMENT, channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, note_id INTEGER REFERENCES note_entries(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));`);
  const user = Number(db.prepare("INSERT INTO users (username, email, password_hash, display_name) VALUES ('u', 'u@t.local', 'h', 'u')").run().lastInsertRowid);
  const server = Number(db.prepare("INSERT INTO servers (name, owner_id, invite_code) VALUES ('S', ?, 'abcdefgh')").run(user).lastInsertRowid);
  const mk = (type) => Number(db.prepare('INSERT INTO channels (server_id, name, type) VALUES (?, ?, ?)').run(server, type, type).lastInsertRowid);
  const notes = mk('notes');
  const text = mk('public');
  const noteId = Number(db.prepare("INSERT INTO note_entries (channel_id, user_id, nonce, ciphertext) VALUES (?, ?, 'n', 'c')").run(notes, user).lastInsertRowid);
  db.prepare("INSERT INTO note_files (channel_id, user_id, note_id, file_name, size) VALUES (?, ?, ?, 'f', 3)").run(notes, user, noteId);

  migrateGlobalNotes();
  migrateGlobalNotes();

  assert.deepEqual(db.prepare('SELECT id FROM channels').all().map((c) => c.id), [text]);
  const row = db.prepare('SELECT * FROM note_entries').get();
  assert.deepEqual([row.id, row.server_id, row.channel_id, row.ciphertext], [noteId, server, notes, 'c']);
  assert.equal(db.prepare('SELECT note_id FROM note_files').get().note_id, noteId);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.prepare('DELETE FROM note_entries WHERE id = ?').run(noteId);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM note_files').get().c, 0);
});
