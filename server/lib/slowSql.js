'use strict';

// DatabaseSync runs on the event loop, so a slow statement (a slow disk, or a wait on another writer) freezes the
// whole server. Names the statement in the log. Only the SQL text is reported, never its parameters.
const SLOW_MS = 200;

function watch(db, report, slowMs = SLOW_MS) {
  const timed = (sql, fn) => (...args) => {
    const started = performance.now();
    try { return fn(...args); } finally {
      const ms = performance.now() - started;
      if (ms > slowMs) report(sql.replace(/\s+/g, ' ').trim().slice(0, 200), ms);
    }
  };
  const prepare = db.prepare.bind(db);
  const exec = db.exec.bind(db);
  db.prepare = (sql) => {
    const statement = prepare(sql);
    for (const method of ['run', 'get', 'all']) statement[method] = timed(sql, statement[method].bind(statement));
    return statement;
  };
  db.exec = (sql) => timed(sql, exec)(sql);
}

module.exports = { watch };
