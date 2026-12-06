import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const sockets = [];
class FakeSocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; this.l = {}; sockets.push(this); }
  addEventListener(n, f) { (this.l[n] ||= []).push(f); }
  send(d) { this.sent.push(JSON.parse(d)); }
  close() { this.readyState = 3; }
  fire(n, e = {}) { (this.l[n] || []).forEach((f) => f(e)); }
  open() { this.readyState = 1; this.fire('open'); }
  say(msg) { this.fire('message', { data: JSON.stringify(msg) }); }
}
const store = new Map();
Object.assign(globalThis, {
  WebSocket: FakeSocket,
  location: { protocol: 'https:', host: 'x.test', pathname: '/m/', reload() {} },
  document: { hidden: false, addEventListener() {} },
  addEventListener() {},
  window: globalThis,
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
});
mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
const { ws } = await import('./ws.js');
const { bus } = await import('./bus.js');
const events = [];
bus.on('ws:open', () => events.push('open'));
bus.on('ws:close', () => events.push('close'));
const tick = (ms) => mock.timers.tick(ms);

test('a socket that looks open but never answers is replaced when the app resumes', () => {
  ws.connect();
  const dead = sockets.at(-1);
  dead.open();
  events.length = 0;
  ws.reconnectNow();
  assert.deepEqual(dead.sent.at(-1), { type: 'ping' });
  assert.equal(sockets.length, 1);
  tick(3100);
  assert.equal(sockets.length, 2, 'a new socket is opened without waiting for the old one to time out');
  assert.deepEqual(events, ['close']);
  dead.fire('close', { code: 1006 });
  assert.equal(sockets.length, 2, 'the old socket cannot trigger another reconnect');
  sockets[1].open();
  assert.deepEqual(events, ['close', 'open']);
});

test('a socket that answers the resume probe is kept', () => {
  const live = sockets.at(-1);
  ws.reconnectNow();
  live.say({ type: 'pong' });
  tick(5000);
  assert.equal(sockets.length, 2);
  assert.equal(live.readyState, 1);
});

test('a connection attempt that hangs is abandoned and retried', () => {
  ws.disconnect();
  ws.connect();
  const hung = sockets.at(-1);
  const before = sockets.length;
  tick(5100);
  assert.equal(hung.readyState, 3);
  tick(1100);
  assert.equal(sockets.length, before + 1);
});
