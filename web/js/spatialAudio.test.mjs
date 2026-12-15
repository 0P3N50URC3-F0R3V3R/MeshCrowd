import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpatialAudio } from './spatialAudio.js';
import { toPanner, distanceGain } from './spatialLayout.mjs';

function fakeContext({ throwOn, sink } = {}) {
  const nodes = [];
  const param = () => ({ value: 0 });
  const node = (kind, extra = {}) => {
    const n = { kind, connected: [], disconnected: false, connect(t) { this.connected.push(t); }, disconnect() { this.disconnected = true; }, ...extra };
    nodes.push(n);
    return n;
  };
  const ctx = {
    nodes, closed: 0, state: 'suspended', resumed: 0,
    destination: { kind: 'destination' },
    createMediaStreamSource() { if (throwOn === 'source') throw new Error('no'); return node('source'); },
    createPanner() { if (throwOn === 'panner') throw new Error('no'); return node('panner', { positionX: param(), positionY: param(), positionZ: param() }); },
    createGain() { return node('gain', { gain: { value: 1 } }); },
    close() { this.closed++; return Promise.resolve(); },
    resume() { this.resumed++; return Promise.resolve(); },
  };
  if (sink === 'ok') ctx.setSinkId = async (id) => { ctx.sink = id; };
  if (sink === 'reject') ctx.setSinkId = async () => { throw new Error('nope'); };
  return ctx;
}
const make = (opts) => { const ctx = fakeContext(opts); return { ctx, sp: createSpatialAudio({ makeContext: () => ctx }) }; };

test('attach builds source -> panner -> gain -> gain -> destination', () => {
  const { ctx, sp } = make();
  assert.equal(sp.attach(1, {}), true);
  assert.equal(sp.size(), 1);
  const [source, panner, dist, vol] = ctx.nodes;
  assert.equal(source.connected[0], panner);
  assert.equal(panner.connected[0], dist);
  assert.equal(dist.connected[0], vol);
  assert.equal(vol.connected[0], ctx.destination);
  assert.equal(panner.panningModel, 'HRTF');
});

test('attaching the same user again replaces the old graph', () => {
  const { ctx, sp } = make();
  sp.attach(1, {});
  const first = ctx.nodes.slice();
  sp.attach(1, {});
  assert.equal(sp.size(), 1);
  assert.ok(first.every((n) => n.disconnected));
});

test('detach disconnects everything and is safe to repeat', () => {
  const { ctx, sp } = make();
  sp.attach(1, {});
  sp.detach(1);
  assert.equal(sp.size(), 0);
  assert.ok(ctx.nodes.every((n) => n.disconnected));
  sp.detach(1);
  sp.detach(99);
});

test('position and volume reach the nodes', () => {
  const { ctx, sp } = make();
  sp.attach(1, {});
  sp.setPosition(1, { x: 50, y: -40 });
  const [, panner, dist, vol] = ctx.nodes;
  const p = toPanner({ x: 50, y: -40 });
  assert.equal(panner.positionX.value, p.x);
  assert.equal(panner.positionZ.value, p.z);
  assert.equal(dist.gain.value, distanceGain({ x: 50, y: -40 }));
  sp.setVolume(1, 0);
  assert.equal(vol.gain.value, 0);
  sp.setVolume(1, 0.7);
  assert.equal(vol.gain.value, 0.7);
  sp.setPosition(42, { x: 1, y: 1 });
  sp.setVolume(42, 1);
});

test('a failing node leaves nothing half-connected and reports false', () => {
  const { ctx, sp } = make({ throwOn: 'panner' });
  assert.equal(sp.attach(1, {}), false);
  assert.equal(sp.size(), 0);
  assert.ok(ctx.nodes.every((n) => n.disconnected));
});

test('a context that cannot be made reports false', () => {
  const sp = createSpatialAudio({ makeContext: () => { throw new Error('no audio'); } });
  assert.equal(sp.attach(1, {}), false);
});

test('setSink: works, missing and rejecting all resolve', async () => {
  const a = make({ sink: 'ok' }); a.sp.attach(1, {});
  await a.sp.setSink('dev');
  assert.equal(a.ctx.sink, 'dev');
  const b = make(); b.sp.attach(1, {});
  await b.sp.setSink('dev');
  const c = make({ sink: 'reject' }); c.sp.attach(1, {});
  await c.sp.setSink('dev');
});

test('resume wakes a suspended context only', async () => {
  const { ctx, sp } = make();
  sp.attach(1, {});
  await sp.resume();
  assert.equal(ctx.resumed, 1);
  ctx.state = 'running';
  await sp.resume();
  assert.equal(ctx.resumed, 1);
});

test('destroy detaches all and closes the context once', async () => {
  const { ctx, sp } = make();
  sp.attach(1, {}); sp.attach(2, {});
  sp.destroy();
  sp.destroy();
  await Promise.resolve();
  assert.equal(sp.size(), 0);
  assert.equal(ctx.closed, 1);
});
