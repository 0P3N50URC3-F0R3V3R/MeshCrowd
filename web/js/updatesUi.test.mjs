import test from 'node:test';
import assert from 'node:assert/strict';
import { renderUpdatesSection } from './updatesUi.mjs';

const t = (key, p) => (p ? `${key}:${JSON.stringify(p)}` : key);

function fakeContainer() {
  const els = {};
  const el = (id) => (els[id] ||= { id, listeners: {}, textContent: '', checked: false, disabled: false, hidden: false, addEventListener(ev, fn) { this.listeners[ev] = fn; } });
  return { innerHTML: '', els, el, querySelector: (sel) => el(sel) };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

test('the checkbox saves the automatic-check setting', async () => {
  const c = fakeContainer();
  const calls = [];
  await renderUpdatesSection(c, { get: async () => ({ supported: true, version: '3.32', enabled: true, lastCheck: 0 }), set: async (s) => calls.push(s), check: async () => ({ status: 'up-to-date' }), apply: async () => {} }, t);
  assert.match(c.innerHTML, /3\.32/);
  assert.match(c.innerHTML, /checked/);
  c.el('#f-upd-auto').listeners.change({ target: { checked: false } });
  assert.deepEqual(calls, [{ enabled: false }]);
});

test('the button checks and shows the result lines', async () => {
  for (const [status, expectKey] of [['up-to-date', 'updates.upToDate'], ['error', 'updates.checkFailed']]) {
    const c = fakeContainer();
    await renderUpdatesSection(c, { get: async () => ({ supported: true, version: '3.32', enabled: true, lastCheck: 0 }), set: async () => {}, check: async () => ({ status }), apply: async () => {} }, t);
    c.el('#f-upd-check').listeners.click();
    await flush(); await flush();
    assert.equal(c.el('#f-upd-result').textContent, expectKey);
  }
});

test('an available update offers an install button that applies it', async () => {
  const c = fakeContainer();
  let applied = 0;
  await renderUpdatesSection(c, { get: async () => ({ supported: true, version: '3.32', enabled: true, lastCheck: 0 }), set: async () => {}, check: async () => ({ status: 'available', candidate: { version: '3.33' } }), apply: async () => { applied++; } }, t);
  c.el('#f-upd-check').listeners.click();
  await flush(); await flush();
  assert.match(c.el('#f-upd-result').textContent, /updates\.available/);
  assert.equal(c.el('#f-upd-install').hidden, false);
  c.el('#f-upd-install').listeners.click();
  await flush();
  assert.equal(applied, 1);
});

test('nothing is rendered when the client has no updater', async () => {
  const c = fakeContainer();
  await renderUpdatesSection(c, { get: async () => ({ supported: false }), set: async () => {}, check: async () => ({}), apply: async () => {} }, t);
  assert.equal(c.innerHTML, '');
});
