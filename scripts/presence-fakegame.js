'use strict';

// Stands in for a game that uses Discord Rich Presence: connects to the first discord-ipc pipe, says hello,
// sets an activity, updates it, clears it and disconnects. Needs nothing but node.
// `node scripts/presence-fakegame.js [--bad]` - with --bad it ends by sending a malformed frame.
const net = require('node:net');

const frame = (op, body) => {
  const data = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(data.length, 4);
  return Buffer.concat([head, data]);
};

function connect(n = 0) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(`\\\\?\\pipe\\discord-ipc-${n}`);
    socket.once('connect', () => resolve(socket));
    socket.once('error', () => (n >= 9 ? reject(new Error('no discord-ipc pipe is open')) : resolve(connect(n + 1))));
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const activity = (extra) => ({ cmd: 'SET_ACTIVITY', nonce: String(Math.random()), args: { pid: process.pid, activity: extra } });

(async () => {
  const socket = await connect();
  socket.on('data', (d) => console.log('<-', d.subarray(8).toString()));
  socket.on('close', () => console.log('* closed by the other side'));
  socket.write(frame(0, { v: 1, client_id: '1234567890' }));
  await wait(300);
  socket.write(frame(1, activity({ details: 'Capture the Flag', state: 'In a lobby', party: { id: 'p', size: [2, 4] }, timestamps: { start: Math.floor(Date.now() / 1000) } })));
  await wait(1500);
  socket.write(frame(1, activity({ details: 'Capture the Flag', state: 'In a match', party: { id: 'p', size: [4, 4] } })));
  await wait(1500);
  socket.write(frame(1, activity(null)));
  await wait(800);
  if (process.argv.includes('--bad')) { socket.write(frame(1, '{not json')); await wait(500); }
  socket.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
