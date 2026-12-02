'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const cp = require('node:child_process');
const express = require('express');

let running = 0;
let peak = 0;
cp.execFile = (bin, args, opts, cb) => {
  peak = Math.max(peak, ++running);
  setTimeout(() => {
    running--;
    fs.writeFileSync(args.at(-1), 'jpg');
    cb(null);
  }, 30);
};
const { posterMiddleware } = require('../lib/videoPoster');

test('posters are extracted one video at a time', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-queue-'));
  fs.mkdirSync(path.join(root, 'channel-1'));
  const names = ['a', 'b', 'c', 'd'];
  for (const n of names) fs.writeFileSync(path.join(root, 'channel-1', `${n}.mp4`), 'x');
  const app = express();
  app.use('/uploads/attachments', posterMiddleware(root));
  const srv = app.listen(0);
  t.after(() => { srv.close(); fs.rmSync(root, { recursive: true, force: true }); });

  const statuses = await Promise.all(names.map((n) => new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${srv.address().port}/uploads/attachments/channel-1/${n}.mp4.poster.jpg`, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  })));

  assert.deepEqual(statuses, [200, 200, 200, 200]);
  assert.equal(peak, 1);
});
