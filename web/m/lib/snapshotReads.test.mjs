import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withReadPointers } from './snapshotReads.mjs';

const data = () => ['servers', 'dms', 'friends', 'prefs', 'config', { state: [{ scopeType: 'channel', scopeId: 1, lastReadMessageId: 26 }], threadsUnread: [] }, 'layout'];
const reads = (d) => d[5].state.map((r) => `${r.scopeType}:${r.scopeId}=${r.lastReadMessageId}`);

test('advances a stored pointer and adds a missing one, leaving the rest alone', () => {
  const out = withReadPointers(data(), new Map([['channel:1', 44], ['dm:2', 7]]));
  assert.deepEqual(reads(out), ['channel:1=44', 'dm:2=7']);
  assert.equal(out[6], 'layout');
  assert.deepEqual(out[5].threadsUnread, []);
});

test('never moves a pointer backwards', () => {
  assert.deepEqual(reads(withReadPointers(data(), new Map([['channel:1', 3]]))), ['channel:1=26']);
});
