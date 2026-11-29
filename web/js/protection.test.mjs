import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROTECT, clientEnv, gateFor, canDownload, createRegistry, hiddenOutside, shownFlags, holdClass, withLiveFlags } from './protection.mjs';

// Read as text: loading the server module would open the real database.
const serverBits = () => {
  const source = fs.readFileSync(new URL('../../server/lib/protection.js', import.meta.url), 'utf8');
  const block = source.match(/const PROTECT = Object\.freeze\(\{([^}]*)\}\)/)[1];
  return Object.fromEntries([...block.matchAll(/(\w+): (\d+)/g)].map(([, name, bit]) => [name, Number(bit)]));
};

const browser = { app: false, capture: null };
const oldApp = { app: true, capture: null };
const newApp = { app: true, capture: () => {} };

test('gate', () => {
  assert.equal(gateFor(PROTECT.appOnly, browser), 'browser');
  assert.equal(gateFor(PROTECT.capture, browser), null);
  assert.equal(gateFor(PROTECT.capture, oldApp), 'update');
  assert.equal(gateFor(PROTECT.appOnly, oldApp), null);
  assert.equal(gateFor(PROTECT.capture | PROTECT.appOnly, newApp), null);
  assert.equal(gateFor(0, browser), null);
  assert.equal(gateFor(undefined, oldApp), null);
});

test('clientEnv detects apps and the capture bridge', () => {
  assert.deepEqual(clientEnv({}), { app: false, capture: null });
  assert.deepEqual(clientEnv({ MeshCrowdAndroid: {} }), { app: true, capture: null });
  for (const key of ['MeshCrowdAndroid', 'dismeshClient']) {
    const calls = [];
    const env = clientEnv({ [key]: { setScreenProtection: (on) => calls.push(on) } });
    assert.equal(env.app, true);
    env.capture(true);
    assert.deepEqual(calls, [true]);
  }
});

test('download rule', () => {
  assert.equal(canDownload(0, false), true);
  assert.equal(canDownload(PROTECT.download, true), false);
  assert.equal(canDownload(PROTECT.download, false), true);
  assert.equal(canDownload(PROTECT.download | PROTECT.downloadAll, false), false);
});

function rig() {
  const log = [];
  const reg = createRegistry({
    capture: (on) => log.push(`capture ${on}`),
    onApply: (el, flags) => { log.push(`apply ${el} ${flags}`); return () => log.push(`remove ${el}`); },
  });
  const captures = () => log.filter((l) => l.startsWith('capture'));
  return { reg, log, captures };
}

test('capture is the union of slots and is only reported on change', () => {
  const { reg, captures } = rig();
  reg.set('main', 'a', PROTECT.capture);
  reg.set('panel', 'b', PROTECT.capture | PROTECT.copy);
  reg.clear('main');
  assert.deepEqual(captures(), ['capture true']);
  reg.clear('panel');
  reg.clear('panel');
  assert.deepEqual(captures(), ['capture true', 'capture false']);
});

test('replacing a slot drops its protection', () => {
  const { reg, log, captures } = rig();
  reg.set('main', 'a', 127);
  reg.set('main', 'a', 0);
  assert.ok(log.includes('remove a'));
  assert.deepEqual(captures(), ['capture true', 'capture false']);
  assert.equal(reg.flags(), 0);
});

test('replacing protected with protected never switches capture off in between', () => {
  const { reg, captures } = rig();
  reg.set('main', 'a', PROTECT.capture);
  reg.set('main', 'b', PROTECT.capture);
  assert.deepEqual(captures(), ['capture true']);
});

test('setting the same element and flags again does nothing', () => {
  const { reg, log } = rig();
  reg.set('main', 'a', PROTECT.watermark);
  const before = log.length;
  reg.set('main', 'a', PROTECT.watermark);
  assert.equal(log.length, before);
});

test('clearPrefix clears only matching slots', () => {
  const { reg } = rig();
  reg.set('m:chat:1', 'a', PROTECT.copy);
  reg.set('m:info:2', 'b', PROTECT.download);
  reg.set('viewer', 'c', PROTECT.watermark);
  reg.clearPrefix('m:');
  assert.equal(reg.flags(), PROTECT.watermark);
});

test('bits match the server', () => {
  assert.deepEqual({ ...PROTECT }, serverBits());
});

test('every protection string exists in en and hu', () => {
  for (const code of ['en', 'hu']) {
    const dict = JSON.parse(fs.readFileSync(new URL(`../../lang/${code}.json`, import.meta.url), 'utf8')).protection;
    for (const key of ['title', 'deterrentHint', 'gateBrowserTitle', 'gateBrowserBody', 'gateUpdateTitle', 'gateUpdateBody', 'placeholder', 'notificationBody', 'downloadBlocked', 'badgeTitle', 'couldNotSave']) {
      assert.ok(dict?.[key], `${code} protection.${key}`);
    }
    for (const bit of Object.keys(PROTECT)) {
      assert.ok(dict?.[bit], `${code} protection.${bit}`);
      assert.ok(dict?.[`${bit}Hint`], `${code} protection.${bit}Hint`);
    }
  }
});

test('hiddenOutside covers redacted, outside and gated items', () => {
  assert.equal(hiddenOutside({}, browser), false);
  assert.equal(hiddenOutside({ protected: true }, newApp), true);
  assert.equal(hiddenOutside({ protectFlags: PROTECT.outside }, newApp), true);
  assert.equal(hiddenOutside({ protectFlags: PROTECT.appOnly }, browser), true);
  assert.equal(hiddenOutside({ protectFlags: PROTECT.capture }, oldApp), true);
  assert.equal(hiddenOutside({ protectFlags: PROTECT.capture }, newApp), false);
});

test('shownFlags is the union over items whose text is actually shown', () => {
  const items = [{ protectFlags: PROTECT.capture }, { protectFlags: PROTECT.watermark | PROTECT.outside }, {}];
  assert.equal(shownFlags(items, (i) => hiddenOutside(i, newApp)), PROTECT.capture);
  assert.equal(shownFlags(items, () => false), PROTECT.capture | PROTECT.watermark | PROTECT.outside);
});

test('two slots on one element each undo only their own work', () => {
  const undone = [];
  let n = 0;
  const reg = createRegistry({ capture: () => {}, onApply: () => { const id = ++n; return () => undone.push(id); } });
  const el = {};
  reg.set('main', el, PROTECT.watermark);
  reg.set('remote', el, PROTECT.copy);
  reg.set('main', el, 0);
  assert.deepEqual(undone, [1]);
  reg.clear('remote');
  assert.deepEqual(undone, [1, 2]);
});

test('a class shared by two holders stays until the last one releases it', () => {
  const classes = new Set();
  const el = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  const first = holdClass(el, 'is-nocopy');
  const second = holdClass(el, 'is-nocopy');
  first();
  first();
  assert.equal(classes.has('is-nocopy'), true);
  second();
  assert.equal(classes.has('is-nocopy'), false);
});

test('a feed entry follows the switches the channel has now', () => {
  const lookup = (serverId, channelId) => (serverId === 1 && channelId === 5 ? PROTECT.outside : 0);
  const entry = { scopeType: 'channel', serverId: 1, scopeId: 5, protectFlags: 0 };
  assert.equal(hiddenOutside(withLiveFlags(entry, lookup), newApp), true);
  assert.equal(withLiveFlags({ ...entry, protectFlags: PROTECT.capture }, lookup).protectFlags, PROTECT.capture | PROTECT.outside);
  const dm = { scopeType: 'dm', scopeId: 5 };
  assert.equal(withLiveFlags(dm, () => 255), dm);
});
