'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startInstance, killAndWait, rmDirWithRetry, waitForPort } = require('./fixtures/federationInstances');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

test('emoji and stickers are cached for good: their file names never get new content', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dismesh-test-'));
  const ports = { port: 18731, httpsPort: 18732 };
  const child = startInstance(dir, ports);
  try {
    await waitForPort(ports.httpsPort);
    for (const kind of ['emoji', 'stickers']) {
      fs.writeFileSync(path.join(dir, kind, 'x.png'), 'x');
      const res = await fetch(`https://127.0.0.1:${ports.httpsPort}/uploads/${kind}/x.png`);
      assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    }
  } finally {
    await killAndWait(child);
    await rmDirWithRetry(dir);
  }
});
