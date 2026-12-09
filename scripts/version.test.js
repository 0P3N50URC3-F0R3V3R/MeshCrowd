'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readVersion } = require('./version');

test('readVersion returns the repo VERSION', () => {
  assert.equal(readVersion(), '3.32');
});

test('readVersion rejects a malformed VERSION', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ver-'));
  fs.writeFileSync(path.join(dir, 'VERSION'), '3.32.1\n');
  assert.throws(() => readVersion(dir), /VERSION/);
  fs.rmSync(dir, { recursive: true });
});

test('Android versionName is derived from VERSION', () => {
  const gradle = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'build.gradle.kts'), 'utf8');
  assert.match(gradle, /versionName\s*=\s*.*VERSION/);
});
