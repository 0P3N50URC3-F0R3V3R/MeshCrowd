import test from 'node:test';
import assert from 'node:assert/strict';
import { pickStartServer } from './startServer.mjs';

const servers = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4, kind: 'site' }];
const layout = [{ type: 'server', id: 4 }, { type: 'folder', id: 'f1', servers: [3, 2] }, { type: 'server', id: 1 }];

test('the last used server opens', () => {
  assert.equal(pickStartServer(2, layout, servers), 2);
});
test('otherwise the first one in the server bar, folders included, sites skipped', () => {
  assert.equal(pickStartServer(0, layout, servers), 3);
  assert.equal(pickStartServer(99, layout, servers), 3);
});
test('no server to open', () => {
  assert.equal(pickStartServer(4, [{ type: 'server', id: 4 }], [{ id: 4, kind: 'site' }]), null);
  assert.equal(pickStartServer(0, [], []), null);
});
