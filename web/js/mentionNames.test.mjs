import test from 'node:test';
import assert from 'node:assert/strict';
import { mentionNamesFor, mentionedUser } from './mentionNames.mjs';

test('server scope: usernames, single-word roles, everyone and here', () => {
  const detail = { members: [{ user: { username: 'Mara' } }], roles: [{ name: 'Mods' }, { name: 'two words' }, { name: '' }] };
  const set = mentionNamesFor({ detail });
  assert.deepEqual([...set].sort(), ['everyone', 'here', 'mara', 'mods']);
  assert.equal(mentionNamesFor({ detail }), set);
  detail.members.push({ user: { username: 'zed' } });
  assert.ok(mentionNamesFor({ detail }).has('zed'));
});

test('dm scope: only the participants; no data: undefined', () => {
  assert.deepEqual([...mentionNamesFor({ dmMembers: [{ username: 'Ann' }, { username: 'bo' }] })], ['ann', 'bo']);
  assert.equal(mentionNamesFor({}), undefined);
  assert.equal(mentionNamesFor(), undefined);
});

test('a rendered @name resolves to its person, a role to nobody', () => {
  const detail = { members: [{ user: { id: 4, username: 'Mara' } }] };
  assert.equal(mentionedUser('@mara', { detail }).id, 4);
  assert.equal(mentionedUser('@mods', { detail }), null);
  assert.equal(mentionedUser('@bo', { dmMembers: [{ id: 9, username: 'bo' }] }).id, 9);
});
