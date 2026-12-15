export const MAP_RADIUS = 100;
const RING = 60;
const GRID_EXTENT = 63;
const MIN_GAP = 15;

const pt = (x, y) => ({ x, y });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function ringSlot(i, n, radius = RING) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return pt(Math.cos(a) * radius, Math.sin(a) * radius);
}

export function clampToMap({ x, y }) {
  const r = Math.hypot(x, y);
  return r > MAP_RADIUS ? pt((x / r) * MAP_RADIUS, (y / r) * MAP_RADIUS) : pt(x, y);
}

export function circleLayout(ids, radius = RING) {
  return new Map(ids.map((id, i) => [id, ringSlot(i, ids.length, radius)]));
}

export function gridLayout(ids, spacing = 40) {
  const n = ids.length;
  const out = new Map();
  if (!n) return out;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  // an odd grid would put someone exactly on the listener, so shift it half a cell sideways
  const shift = cols % 2 === 1 && rows % 2 === 1 ? spacing / 2 : 0;
  const raw = ids.map((id, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    return [id, pt((c - (cols - 1) / 2) * spacing + shift, (r - (rows - 1) / 2) * spacing)];
  });
  const maxAbs = Math.max(...raw.map(([, p]) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  const k = maxAbs > GRID_EXTENT ? GRID_EXTENT / maxAbs : 1;
  for (const [id, p] of raw) out.set(id, pt(p.x * k, p.y * k));
  return out;
}

export function randomLayout(ids, rng = Math.random) {
  const out = new Map();
  for (const id of ids) {
    const a = rng() * 2 * Math.PI;
    const r = 25 + rng() * (MAP_RADIUS - 10 - 25);
    out.set(id, pt(Math.cos(a) * r, Math.sin(a) * r));
  }
  return out;
}

// Pinned people keep their spot; everyone else takes the free places of an even circle.
export function autoPlace(positions, pinned, ids) {
  const out = new Map();
  const n = ids.length;
  const fixed = ids.filter((id) => pinned.has(id) && positions.has(id));
  const loose = ids.filter((id) => !fixed.includes(id));
  for (const id of fixed) out.set(id, positions.get(id));

  let slots = Array.from({ length: n }, (_, i) => i);
  for (const id of fixed) {
    if (!slots.length) break;
    const p = positions.get(id);
    let best = 0;
    for (let k = 1; k < slots.length; k++) {
      if (dist(ringSlot(slots[k], n), p) < dist(ringSlot(slots[best], n), p)) best = k;
    }
    slots.splice(best, 1);
  }

  const taken = fixed.map((id) => positions.get(id));
  loose.forEach((id, i) => {
    const slot = slots[i] ?? i;
    let chosen = ringSlot(slot, n);
    for (const radius of [RING, 80, 40, 90]) {
      const cand = ringSlot(slot, n, radius);
      if (taken.every((q) => dist(q, cand) >= MIN_GAP)) { chosen = cand; break; }
    }
    taken.push(chosen);
    out.set(id, chosen);
  });
  return out;
}

export function toPanner({ x, y }) {
  let px = x / 10;
  let pz = y / 10;
  const d = Math.hypot(px, pz);
  if (d < 0.5) {
    if (d === 0) pz = -0.5;
    else { px = (px / d) * 0.5; pz = (pz / d) * 0.5; }
  }
  return { x: px, y: 0, z: pz };
}

export function distanceGain({ x, y }) {
  const d = Math.hypot(x, y);
  if (d <= RING) return 1;
  if (d >= MAP_RADIUS) return 0.15;
  return 1 - ((d - RING) / (MAP_RADIUS - RING)) * 0.85;
}
