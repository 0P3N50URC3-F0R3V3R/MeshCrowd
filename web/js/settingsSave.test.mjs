import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutosave, createDirtyForm, defaultEvent } from './settingsSave.mjs';

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test('commit skips a value equal to the saved one', async () => {
  let calls = 0;
  const a = createAutosave({ initial: 'x', save: async () => { calls++; } });
  assert.deepEqual(await a.commit('x'), { ok: true });
  assert.equal(calls, 0);
  assert.equal(a.state(), 'idle');
});

test('commit saves a new value and remembers it', async () => {
  const seen = [];
  const a = createAutosave({ initial: 1, save: async (v) => { seen.push(v); } });
  assert.deepEqual(await a.commit(2), { ok: true });
  assert.deepEqual(seen, [2]);
  assert.equal(a.saved(), 2);
  assert.equal(a.state(), 'saved');
});

test('a rejected save reverts to the last saved value', async () => {
  const boom = new Error('nope');
  const a = createAutosave({ initial: 'old', save: async () => { throw boom; } });
  const r = await a.commit('new');
  assert.deepEqual(r, { ok: false, error: boom, revertTo: 'old' });
  assert.equal(a.saved(), 'old');
  assert.equal(a.state(), 'error');
});

test('a late reply of an older save does not overwrite a newer one', async () => {
  const first = deferred();
  const second = deferred();
  const pending = [first, second];
  const a = createAutosave({ initial: 0, save: () => pending.shift().promise });
  const p1 = a.commit(1);
  const p2 = a.commit(2);
  second.resolve();
  await p2;
  first.resolve();
  await p1;
  assert.equal(a.saved(), 2);
});

test('a failed older save does not revert a newer saved value', async () => {
  const first = deferred();
  const second = deferred();
  const pending = [first, second];
  const a = createAutosave({ initial: 0, save: () => pending.shift().promise });
  const p1 = a.commit(1);
  const p2 = a.commit(2);
  second.resolve();
  await p2;
  first.reject(new Error('late'));
  const r1 = await p1;
  assert.equal(r1.ok, false);
  assert.equal(r1.revertTo, 2);
  assert.equal(a.saved(), 2);
});

test('objects compare by content', async () => {
  let calls = 0;
  const a = createAutosave({ initial: { a: 1 }, save: async () => { calls++; } });
  await a.commit({ a: 1 });
  assert.equal(calls, 0);
  await a.commit({ a: 2 });
  assert.equal(calls, 1);
});

test('dirty form: dirty after a change, clean after markClean, discard returns the baseline', () => {
  let current = { name: 'a' };
  const f = createDirtyForm({ read: () => current, save: async () => {} });
  assert.equal(f.isDirty(), false);
  current = { name: 'b' };
  assert.equal(f.isDirty(), true);
  assert.deepEqual(f.discard(), { name: 'a' });
  f.markClean();
  assert.equal(f.isDirty(), false);
  current = { name: 'a' };
  assert.equal(f.isDirty(), true);
});

test('dirty form: an explicit initial value is the baseline', () => {
  const f = createDirtyForm({ read: () => 'b', save: async () => {}, initial: 'a' });
  assert.equal(f.isDirty(), true);
  assert.equal(f.discard(), 'a');
});

test('dirty form: save marks clean only when the save succeeds', async () => {
  let current = 1;
  let fail = true;
  const f = createDirtyForm({ read: () => current, save: async () => { if (fail) throw new Error('x'); } });
  current = 2;
  await assert.rejects(f.save());
  assert.equal(f.isDirty(), true);
  fail = false;
  await f.save();
  assert.equal(f.isDirty(), false);
});

test('defaultEvent: change for choices, blur for text', () => {
  assert.equal(defaultEvent('INPUT', 'checkbox'), 'change');
  assert.equal(defaultEvent('INPUT', 'radio'), 'change');
  assert.equal(defaultEvent('INPUT', 'range'), 'change');
  assert.equal(defaultEvent('INPUT', 'color'), 'change');
  assert.equal(defaultEvent('SELECT', undefined), 'change');
  assert.equal(defaultEvent('INPUT', 'text'), 'blur');
  assert.equal(defaultEvent('INPUT', 'number'), 'blur');
  assert.equal(defaultEvent('TEXTAREA', undefined), 'blur');
});
