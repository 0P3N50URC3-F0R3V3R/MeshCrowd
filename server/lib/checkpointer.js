'use strict';

// WAL checkpoints fsync the database, which takes 100 ms and up on a spinning disk. DatabaseSync would do that
// on the event loop and freeze every request and socket, so it runs here, on a thread with its own connection.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const INTERVAL_MS = 30_000;
// Below this the WAL holds little more than the previous restart write, so an idle server leaves the disk alone.
const RESTART_MIN_PAGES = 4;

function run() {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(workerData.dbPath);
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  const timer = setInterval(() => {
    try {
      const started = performance.now();
      const { log, checkpointed } = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
      // The first commit after a complete checkpoint restarts the WAL and syncs its header: pay that here too.
      if (log > RESTART_MIN_PAGES && log === checkpointed) db.exec("INSERT INTO meta (key, value) VALUES ('wal_restart', 1) ON CONFLICT(key) DO UPDATE SET value = 1 - value");
      parentPort.postMessage({ ms: performance.now() - started, pages: checkpointed });
    } catch (err) {
      parentPort.postMessage({ error: err.message });
    }
  }, workerData.intervalMs);
  parentPort.once('message', () => { clearInterval(timer); db.close(); parentPort.close(); });
}

let worker = null;

function start(dbPath, { intervalMs = INTERVAL_MS, onReport } = {}) {
  worker = new Worker(__filename, { workerData: { checkpointer: true, dbPath, intervalMs } });
  worker.unref();
  const started = worker;
  worker.on('exit', () => { if (worker === started) worker = null; });
  if (onReport) worker.on('message', onReport);
  worker.on('error', (err) => onReport?.({ error: err.message }));
  return worker;
}

function stop() {
  const w = worker;
  if (!w) return Promise.resolve();
  worker = null;
  w.ref();
  return new Promise((resolve) => {
    w.once('exit', () => resolve());
    w.postMessage('stop');
  });
}

if (!isMainThread && workerData?.checkpointer) run();

module.exports = { start, stop };
