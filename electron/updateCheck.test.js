'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const core = require('./updateCheck');

const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'updater-vectors.json'), 'utf8'));

for (const c of vectors.compare) {
  test(`compare ${c.a} vs ${c.b}`, () => assert.equal(core.compareVersions(c.a, c.b), c.expect));
}
for (const c of vectors.parse) {
  test(`parse "${c.tag}"`, () => assert.equal(core.parseTag(c.tag) !== null, c.expect));
}
for (const c of vectors.pick) {
  test(`pick: ${c.name}`, () => assert.deepEqual(core.pickCandidate(c.releases, new RegExp(c.pattern)), c.expect));
}
for (const c of vectors.decide) {
  test(`decide: ${c.name}`, () => assert.equal(core.decide(c.input).action, c.expect.action));
}
test('nextDelayMs spans 2 to 3 hours', () => {
  assert.equal(core.nextDelayMs(() => 0), 7200000);
  assert.equal(core.nextDelayMs(() => 1), 10800000);
});
