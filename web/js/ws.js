import { bus } from './bus.js';
import './offlineTracker.js';

let socket = null;
let reconnectDelay = 1000;
let reconnectTimer = null;
let pingTimer = null;
let manuallyClosed = false;

const CONNECT_TIMEOUT_MS = 5000;
const PROBE_TIMEOUT_MS = 3000;
let connectTimer = null;
let probeTimer = null;
let heard = 0;

function connect() {
  manuallyClosed = false;
  clearTimeout(reconnectTimer);
  clearTimeout(connectTimer);
  const wsProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${wsProtocol}//${location.host}/ws`;
  const thisSocket = new WebSocket(url);
  socket = thisSocket;
  // Events of a socket that was replaced must not touch the new one.
  const current = () => socket === thisSocket;

  // A phone that was just woken can leave the first attempt hanging for a long time: try again instead.
  connectTimer = setTimeout(() => { if (current() && thisSocket.readyState === WebSocket.CONNECTING) abandon(); }, CONNECT_TIMEOUT_MS);

  thisSocket.addEventListener('open', () => {
    if (!current()) return;
    clearTimeout(connectTimer);
    heard++;
    reconnectDelay = 1000;
    bus.emit('ws:open');
    clearInterval(pingTimer);
    pingTimer = setInterval(() => send({ type: 'ping' }), 25000);
  });

  thisSocket.addEventListener('message', (evt) => {
    if (!current()) return;
    heard++;
    let msg;
    try { msg = JSON.parse(evt.data); } catch { return; }
    if (!msg || typeof msg.type !== 'string' || msg.type === 'pong') return;
    bus.emit('ws:message', msg);
    bus.emit(`ws:${msg.type}`, msg);
  });

  thisSocket.addEventListener('close', (evt) => {
    if (!current()) return;
    clearInterval(pingTimer);
    clearTimeout(connectTimer);
    if (evt.code === 4003) {
      // This device's session was revoked from another one: the cookie is dead, reconnecting would loop on 401.
      manuallyClosed = true;
      location.reload();
      return;
    }
    bus.emit('ws:close');
    if (!manuallyClosed) scheduleReconnect();
  });

  thisSocket.addEventListener('error', () => {
    if (current()) thisSocket.close();
  });
}

// Drops a socket that is not answering without waiting for the OS to time it out, and reconnects at once.
function abandon() {
  const old = socket;
  socket = null;
  clearInterval(pingTimer);
  clearTimeout(connectTimer);
  clearTimeout(probeTimer);
  try { old?.close(); } catch { /* already gone */ }
  bus.emit('ws:close');
  reconnectDelay = 1000;
  connect();
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectDelay = Math.min(reconnectDelay * 1.6, 15000);
    connect();
  }, reconnectDelay);
}

// Called when the app comes back to the foreground. A backgrounded mobile WebView can sit disconnected well
// past its backoff window (the OS throttles timers while hidden), or keep a socket that still reports OPEN
// although the connection died while the phone slept, so an open socket is asked to prove it is alive.
function reconnectNow() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    clearTimeout(probeTimer);
    const before = heard;
    send({ type: 'ping' });
    probeTimer = setTimeout(() => { if (socket && heard === before) abandon(); }, PROBE_TIMEOUT_MS);
    return;
  }
  if (socket && socket.readyState === WebSocket.CONNECTING) return;
  clearTimeout(reconnectTimer);
  reconnectDelay = 1000;
  connect();
}

function send(payload) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function disconnect() {
  manuallyClosed = true;
  clearTimeout(reconnectTimer);
  clearTimeout(connectTimer);
  clearTimeout(probeTimer);
  clearInterval(pingTimer);
  socket?.close();
}

function sendTyping(scopeType, scopeId) {
  send({ type: 'typing', scopeType, scopeId });
}

export const ws = { connect, disconnect, send, sendTyping, reconnectNow };

// Native app hosts (currently just the Android WebView wrapper) call this directly by name
// rather than importing the module, since they inject a plain evaluateJavascript snippet.
window.__dismeshForceReconnect = reconnectNow;
