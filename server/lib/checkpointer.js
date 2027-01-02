'use strict';

// WAL checkpoints fsync the database, which takes 100 ms and up on a spinning disk. DatabaseSync would do that
// on the event loop and freeze every request and socket, so it runs here, on a thread with its own connection.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

// Not more often: the first commit after a complete checkpoint restarts the WAL and syncs it on the event loop.
const INTERVAL_MS = 5 * 60_000;

function run() {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(workerData.dbPath);
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  const timer = setInterval(() => {
    try {
      const started = performance.now();
      // Never write through this connection: a commit from another one empties the server's whole page cache.
      const { checkpointed } = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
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
