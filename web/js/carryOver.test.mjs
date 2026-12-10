import test from 'node:test';
import assert from 'node:assert';
import { carryOver, takeCarried } from './carryOver.mjs';

test('a rebuild in the same task gets the state once', () => {
  carryOver('chat:channel:1', { n: 1 });
  assert.deepStrictEqual(takeCarried('chat:channel:1'), { n: 1 });
  assert.strictEqual(takeCarried('chat:channel:1'), undefined);
});

test('a later visit starts fresh', async () => {
  carryOver('chat:channel:2', { n: 2 });
  await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(takeCarried('chat:channel:2'), undefined);
});

test('state is per view', () => {
  carryOver('chat:channel:3', { n: 3 });
  assert.strictEqual(takeCarried('chat:channel:4'), undefined);
});
