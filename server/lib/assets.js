'use strict';

const { db } = require('../db');

// Custom emoji, stickers and sounds belong to a server, or to the whole instance (server_id NULL).
// A server's own item hides a shared one of the same name there.
function assetsForServer(table, serverId) {
  return db.prepare(
    `SELECT a.* FROM ${table} a
      WHERE a.server_id = ?
         OR (a.server_id IS NULL AND NOT EXISTS (SELECT 1 FROM ${table} o WHERE o.server_id = ? AND o.name = a.name COLLATE NOCASE))
      ORDER BY a.name COLLATE NOCASE ASC`
  ).all(serverId, serverId);
}

// A DM has no server, so what is usable there is the shared set plus that of every server the user is in.
function assetsForUser(table, userId) {
  return db.prepare(
    `SELECT a.*, s.name AS serverName FROM ${table} a
       LEFT JOIN servers s ON s.id = a.server_id
      WHERE a.server_id IS NULL OR EXISTS (SELECT 1 FROM server_members sm WHERE sm.server_id = a.server_id AND sm.user_id = ?)
      ORDER BY s.name COLLATE NOCASE ASC, a.name COLLATE NOCASE ASC`
  ).all(userId);
}

function usableOnServer(table, id, serverId) {
  return db.prepare(`SELECT * FROM ${table} WHERE id = ? AND (server_id = ? OR server_id IS NULL)`).get(Number(id), serverId) || null;
}

function userCanUse(table, userId, id) {
  return !!db.prepare(
    `SELECT 1 FROM ${table} a WHERE a.id = ?
       AND (a.server_id IS NULL OR EXISTS (SELECT 1 FROM server_members sm WHERE sm.server_id = a.server_id AND sm.user_id = ?))`
  ).get(Number(id), userId);
}

module.exports = { assetsForServer, assetsForUser, usableOnServer, userCanUse };
