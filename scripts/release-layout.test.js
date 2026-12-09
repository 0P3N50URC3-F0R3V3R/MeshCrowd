const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('server package ships VERSION, Launcher.exe and update-server.exe and never data/', () => {
  const { INCLUDE } = require('./build-portable.js');
  for (const f of ['VERSION', 'Launcher.exe', 'update-server.exe']) assert.ok(INCLUDE.includes(f), f);
  assert.ok(!INCLUDE.some((f) => f === 'data' || f.startsWith('data/')));
});

test('client package gets version.txt and updater.exe', () => {
  const src = read('build-client.js');
  assert.match(src, /version\.txt/);
  assert.match(src, /updater\.exe/);
});
