import { toPanner, distanceGain } from './spatialLayout.mjs';

const defaultContext = () => new (window.AudioContext || window.webkitAudioContext)();

function put(param, legacy, value) {
  if (param) param.value = value;
  else legacy?.();
}

// One shared AudioContext. Each remote voice runs source -> panner -> distance gain -> volume gain -> speakers.
// Distance falloff is its own gain (not the panner's) so the audible floor is exact.
export function createSpatialAudio({ makeContext = defaultContext } = {}) {
  let ctx = null;
  const peers = new Map();

  function context() {
    if (!ctx) ctx = makeContext();
    return ctx;
  }

  function teardown(entry) {
    for (const node of entry.nodes) { try { node.disconnect(); } catch { /* already disconnected */ } }
  }

  function detach(userId) {
    const entry = peers.get(userId);
    if (!entry) return;
    teardown(entry);
    peers.delete(userId);
  }

  function attach(userId, stream) {
    detach(userId);
    const nodes = [];
    try {
      const c = context();
      const source = c.createMediaStreamSource(stream);
      nodes.push(source);
      const panner = c.createPanner();
      nodes.push(panner);
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.rolloffFactor = 0;
      const dist = c.createGain();
      nodes.push(dist);
      const vol = c.createGain();
      nodes.push(vol);
      source.connect(panner);
      panner.connect(dist);
      dist.connect(vol);
      vol.connect(c.destination);
      peers.set(userId, { nodes, panner, dist, vol });
      return true;
    } catch {
      teardown({ nodes });
      return false;
    }
  }

  function setPosition(userId, pos) {
    const e = peers.get(userId);
    if (!e) return;
    const p = toPanner(pos);
    put(e.panner.positionX, () => e.panner.setPosition(p.x, p.y, p.z), p.x);
    if (e.panner.positionX) { e.panner.positionY.value = p.y; e.panner.positionZ.value = p.z; }
    e.dist.gain.value = distanceGain(pos);
  }

  function setVolume(userId, gain) {
    const e = peers.get(userId);
    if (e) e.vol.gain.value = gain;
  }

  async function setSink(deviceId) {
    if (!ctx || typeof ctx.setSinkId !== 'function') return;
    try { await ctx.setSinkId(deviceId || ''); } catch { /* device gone or refused: stays on the current output */ }
  }

  async function resume() {
    if (!ctx || ctx.state !== 'suspended') return;
    try { await ctx.resume(); } catch { /* stays suspended until the next gesture */ }
  }

  function destroy() {
    for (const id of [...peers.keys()]) detach(id);
    const c = ctx;
    ctx = null;
    if (c) Promise.resolve().then(() => c.close()).catch(() => {});
  }

  return { attach, detach, setPosition, setVolume, setSink, resume, has: (id) => peers.has(id), size: () => peers.size, destroy, _context: () => ctx };
}
