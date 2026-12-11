import test from 'node:test';
import assert from 'node:assert/strict';
import { memberNameFx, memberNameColor } from './permissions.js';

const roles = [{ id: 1, color: '#00ff00', position: 1 }];
const member = (over) => ({ roleIds: [1], nameColor: null, user: { nameColor: '#800080', nameEffect: 'gradient' }, ...over });

test('a server role colour outranks the own look', () => {
  assert.equal(memberNameColor(roles, member()), '#00ff00');
  assert.deepEqual([memberNameFx(roles, member()).color, memberNameFx(roles, member()).effect], ['#00ff00', '']);
});

test('instance staff keep their own look over role and member colours', () => {
  const staff = member({ ownLook: true, nameColor: '#ff0000' });
  assert.equal(memberNameColor(roles, staff), '#800080');
  assert.deepEqual([memberNameFx(roles, staff).color, memberNameFx(roles, staff).effect], ['#800080', 'gradient']);
});

test('staff without a look of their own get the role colour', () => {
  const plain = member({ ownLook: true, user: {} });
  assert.equal(memberNameColor(roles, plain), '#00ff00');
  assert.equal(memberNameFx(roles, plain).color, '#00ff00');
});
