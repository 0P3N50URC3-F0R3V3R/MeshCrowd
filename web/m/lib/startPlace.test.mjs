import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStartView, restorablePlace, canRestore } from './startPlace.mjs';

test('the phone setting wins over the profile setting', () => {
  assert.equal(resolveStartView('you', 'lastLocation'), 'you');
});
test('without a phone setting the profile setting decides', () => {
  assert.equal(resolveStartView(null, 'lastLocation'), 'last');
  assert.equal(resolveStartView(null, 'servers'), 'servers');
  assert.equal(resolveStartView(null, 'home'), 'messages');
  assert.equal(resolveStartView(null, undefined), 'messages');
});

test('the topmost restorable screen is remembered, without the one-off jump target', () => {
  const stack = [{ name: 'tab', params: {} }, { name: 'chat', params: { kind: 'channel', serverId: 1, channelId: 2, jumpToMessageId: 9 } }, { name: 'info', params: {} }];
  assert.deepEqual(restorablePlace(stack), { name: 'chat', params: { kind: 'channel', serverId: 1, channelId: 2 } });
});
test('nothing is remembered once back on a tab, and calls are never rejoined', () => {
  assert.equal(restorablePlace([{ name: 'tab', params: {} }]), null);
  assert.equal(restorablePlace([{ name: 'tab', params: {} }, { name: 'voice', params: { kind: 'dm', dmId: 1 } }]), null);
});

test('a place is restored only while it is still reachable', () => {
  const have = { dms: [{ id: 5 }], servers: [{ id: 1 }] };
  assert.equal(canRestore({ name: 'chat', params: { kind: 'dm', dmId: 5 } }, have), true);
  assert.equal(canRestore({ name: 'chat', params: { kind: 'dm', dmId: 6 } }, have), false);
  assert.equal(canRestore({ name: 'site', params: { serverId: 1 } }, have), true);
  assert.equal(canRestore({ name: 'forum', params: { serverId: 2, channelId: 3 } }, have), false);
  assert.equal(canRestore(null, have), false);
});
