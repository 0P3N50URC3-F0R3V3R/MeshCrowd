import test from 'node:test';
import assert from 'node:assert/strict';
import { checklistLevel, checklistProgress, moveRow, messageAsText, displayItems } from './checklistModel.mjs';

const cl = { creatorId: 1, editors: [{ userId: 2, level: 'check' }, { userId: 3, level: 'edit' }], items: [{ checked: true }, { checked: false }] };

test('levels: creator and edit helper edit, check helper ticks, stranger nothing', () => {
  assert.equal(checklistLevel(cl, 1), 'edit');
  assert.equal(checklistLevel(cl, 2), 'check');
  assert.equal(checklistLevel(cl, 3), 'edit');
  assert.equal(checklistLevel(cl, 9), null);
  assert.equal(checklistLevel(null, 1), null);
});

test('progress counts checked items', () => {
  assert.deepEqual(checklistProgress(cl), { done: 1, total: 2 });
});

test('moveRow swaps neighbours and ignores moves off either end', () => {
  assert.deepEqual(moveRow([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moveRow([1, 2, 3], 0, -1), [1, 2, 3]);
  assert.deepEqual(moveRow([1, 2, 3], 2, 1), [1, 2, 3]);
});

test('copy text: checklist and poll go whole, title first', () => {
  assert.equal(messageAsText({ content: 'Shop', checklist: { items: [{ label: 'milk', checked: true }, { label: 'eggs', checked: false }] } }), 'Shop\n[x] milk\n[ ] eggs');
  assert.equal(messageAsText({ content: 'Pizza?', poll: { options: [{ label: 'yes', voterIds: [1, 2] }, { label: 'no', voterIds: [] }] } }), 'Pizza?\n- yes (2)\n- no (0)');
  assert.equal(messageAsText({ content: 'plain' }), 'plain');
});

test('displayItems sinks or lifts checked items and keeps hand order in each group', () => {
  const items = [{ id: 1, checked: true }, { id: 2, checked: false }, { id: 3, checked: true }, { id: 4, checked: false }];
  assert.deepEqual(displayItems(items, 'uncheckedFirst').map((i) => i.id), [2, 4, 1, 3]);
  assert.deepEqual(displayItems(items, 'uncheckedLast').map((i) => i.id), [1, 3, 2, 4]);
  assert.deepEqual(displayItems(items, 'manual').map((i) => i.id), [1, 2, 3, 4]);
  assert.deepEqual(displayItems(items, 'bogus').map((i) => i.id), [1, 2, 3, 4]);
  assert.deepEqual(displayItems(items).map((i) => i.id), [2, 4, 1, 3]);
});
