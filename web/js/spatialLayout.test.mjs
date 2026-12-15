import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_RADIUS, circleLayout, gridLayout, randomLayout, autoPlace, clampToMap, toPanner, distanceGain } from './spatialLayout.mjs';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

test('circle: even ring, first at the top, nobody close', () => {
  const m = circleLayout([1, 2, 3, 4]);
  for (const p of m.values()) assert.ok(near(Math.hypot(p.x, p.y), 60));
  assert.ok(near(m.get(1).x, 0) && near(m.get(1).y, -60));
  const pts = [...m.values()];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(d(pts[i], pts[j]) > 40);
});

test('circle: empty and single', () => {
  assert.equal(circleLayout([]).size, 0);
  const p = circleLayout([7]).get(7);
  assert.ok(Number.isFinite(p.x) && near(Math.hypot(p.x, p.y), 60));
});

test('grid: 200 people stay unique, off the centre and inside the map', () => {
  const ids = Array.from({ length: 200 }, (_, i) => i);
  const pts = [...gridLayout(ids).values()];
  assert.equal(new Set(pts.map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`)).size, 200);
  for (const p of pts) {
    assert.ok(!(p.x === 0 && p.y === 0));
    assert.ok(Math.hypot(p.x, p.y) <= MAP_RADIUS);
  }
  const min = Math.min(...pts.flatMap((a, i) => pts.slice(i + 1).map((b) => d(a, b))));
  assert.ok(min >= 1);
});

test('grid: 1, 2 and 9 people never sit on the listener', () => {
  for (const n of [1, 2, 9]) {
    for (const p of gridLayout(Array.from({ length: n }, (_, i) => i)).values()) assert.ok(Math.hypot(p.x, p.y) > 1);
  }
});

test('random: stays inside the band', () => {
  const m = randomLayout(Array.from({ length: 50 }, (_, i) => i), seeded(42));
  for (const p of m.values()) {
    const r = Math.hypot(p.x, p.y);
    assert.ok(r >= 25 - 1e-9 && r <= 90 + 1e-9);
  }
});

test('autoPlace: pinned keeps its spot, a newcomer gets a free one', () => {
  const pinnedPos = { x: 10, y: 70 };
  const pos = new Map([[1, pinnedPos], [2, { x: 0, y: -60 }], [3, { x: 50, y: 20 }], [4, { x: -50, y: 20 }]]);
  const out = autoPlace(pos, new Set([1]), [1, 2, 3, 4, 5]);
  assert.deepEqual(out.get(1), pinnedPos);
  const pts = [...out.entries()];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(d(pts[i][1], pts[j][1]) >= 15, `${pts[i][0]} vs ${pts[j][0]}`);
});

test('autoPlace: with nobody pinned it is the even circle, and leaving re-spreads', () => {
  const full = autoPlace(new Map(), new Set(), [1, 2, 3, 4]);
  assert.deepEqual([...full.values()].map((p) => [p.x.toFixed(6), p.y.toFixed(6)]), [...circleLayout([1, 2, 3, 4]).values()].map((p) => [p.x.toFixed(6), p.y.toFixed(6)]));
  const fewer = autoPlace(full, new Set(), [1, 3, 4]);
  const ang = [...fewer.values()].map((p) => Math.atan2(p.y, p.x));
  const gap = (ang[1] - ang[0] + 2 * Math.PI) % (2 * Math.PI);
  assert.ok(near(gap, (2 * Math.PI) / 3, 1e-9));
});

test('autoPlace: a pinned id with no stored position is treated as loose', () => {
  const out = autoPlace(new Map(), new Set([1]), [1, 2]);
  assert.equal(out.size, 2);
  for (const p of out.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('clampToMap pulls outsiders in and leaves insiders', () => {
  assert.deepEqual(clampToMap({ x: 500, y: 0 }), { x: 100, y: 0 });
  assert.deepEqual(clampToMap({ x: 3, y: 4 }), { x: 3, y: 4 });
});

test('toPanner: never on top of the listener, right and front map correctly', () => {
  assert.ok(Math.abs(toPanner({ x: 0, y: 0 }).z) >= 0.5);
  const p = toPanner({ x: 100, y: -100 });
  assert.ok(p.x > 0 && p.z < 0 && p.y === 0);
});

test('distanceGain: full near, floor far, monotonic', () => {
  assert.equal(distanceGain({ x: 0, y: -20 }), 1);
  assert.equal(distanceGain({ x: 60, y: 0 }), 1);
  assert.equal(distanceGain({ x: 100, y: 0 }), 0.15);
  let prev = 1;
  for (let r = 60; r <= 100; r += 5) { const g = distanceGain({ x: r, y: 0 }); assert.ok(g <= prev); prev = g; }
});
