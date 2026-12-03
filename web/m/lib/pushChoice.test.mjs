import test from 'node:test';
import assert from 'node:assert/strict';
import { pushStatusKey } from './pushChoice.mjs';

test('Google status follows registration and the reason it failed', () => {
  const s = { pushProvider: 'google', googleRegistered: false, pushError: '' };
  assert.equal(pushStatusKey(s), 'm.pushGoogleWaiting');
  assert.equal(pushStatusKey({ ...s, googleRegistered: true }), 'm.pushOn');
  assert.equal(pushStatusKey({ ...s, pushError: 'device' }), 'm.pushGoogleNoDevice');
  assert.equal(pushStatusKey({ ...s, pushError: 'server' }), 'm.pushGoogleNoServer');
});

test('UnifiedPush and Off have their own status', () => {
  assert.equal(pushStatusKey({ pushProvider: 'unifiedpush', pushRegistered: true }), 'm.pushOn');
  assert.equal(pushStatusKey({ pushProvider: 'unifiedpush', pushRegistered: false }), 'm.pushWaiting');
  assert.equal(pushStatusKey({ pushProvider: 'off', pushRegistered: true }), 'm.pushOff');
});
