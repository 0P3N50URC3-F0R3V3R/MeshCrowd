// Records the phone tour on the emulator, one clip per scene. Usage: TOUR_LANG=en|hu node android.mjs <outDir> <shotsDir>
// Needs the debug APK (its WebView is debuggable) already pointed at http://localhost:8099 (adb reverse tcp:8099 tcp:8099)
// and the seeded server from world.mjs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { sh, key, shot as rawShot, startRecord, pull } from './droid.mjs';
import { attach } from './webview.mjs';
import { sleep, PASSWORD, LANG, L, N } from './lib.mjs';

const out = process.argv[2];
const shots = process.argv[3];
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(shots, { recursive: true });
const only = process.env.TOUR_ONLY?.split(',');

let w = await attach();
await w.js(`localStorage.setItem('dismesh_lang', '${LANG}'); location.reload()`);
await sleep(7000); w.close(); w = await attach();
if (await w.js('!!document.querySelector("#f-username")')) {
  await w.type('#f-username', 'mara'); await w.type('#f-password', PASSWORD);
  await w.js('document.querySelector("#auth-submit").click()'); await sleep(10000);
}
sh('settings put system show_touches 1');

const hidden = async (fn) => {
  await w.js(`document.head.insertAdjacentHTML('beforeend', '<style id="tour-hide">#tour-cap,.toast-stack{visibility:hidden!important}</style>')`);
  await w.js('document.activeElement?.blur()'); await sleep(900); await fn();
  await w.js(`document.getElementById('tour-hide').remove()`);
};
const shot = (n) => hidden(() => rawShot(`${shots}/m-${n}.png`));
const caption = (text) => w.js(`(() => {
  let d = document.getElementById('tour-cap');
  if (!d) {
    d = document.createElement('div'); d.id = 'tour-cap';
    d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:128px;z-index:2147483640;pointer-events:none;background:rgba(9,14,24,.9);color:#fff;font:600 15px/1.35 system-ui,sans-serif;padding:10px 14px;border-radius:16px;border:1px solid #14b8a6;text-align:center';
    document.body.append(d);
  }
  d.textContent = ${JSON.stringify(text)};
})()`);
const tab = (n) => w.tap(`.m-tab[data-tab=${n}]`);
const back = async (n = 1) => { for (let i = 0; i < n; i++) await key('KEYCODE_BACK', 1100); };
const swipe = async (y1, y2, ms = 800, pause = 1300) => { sh(`input swipe 540 ${y1} 540 ${y2} ${ms}`); await sleep(pause); };
const channel = (name) => w.tap('.m-row.m-chan', name, 2500);
const home = async () => {
  for (let i = 0; i < 4 && !(await w.locate('.m-tab[data-tab=servers]')); i++) await key('KEYCODE_BACK', 900);
  if (!sh('dumpsys activity activities | grep -E "ResumedActivity"').includes('com.meshcrowd.app')) { sh('monkey -p com.meshcrowd.app -c android.intent.category.LAUNCHER 1'); await sleep(2500); }
  await tab('servers');
};
const send = async (text) => { await w.type('#c-input', text); await w.tap('#c-send', '', 2500); };

const marks = [];
const scene = async (name, title, fn) => {
  if (only && !only.includes(name)) return;
  try {
    await home();
    await caption(title);
    const stop = startRecord(`t-${name}`); await sleep(1200);
    try { await fn(); } finally { await stop(); }
    pull(`t-${name}`, `${out}/${name}.mp4`);
    marks.push(name); console.log('ok  ', name);
  } catch (e) { console.log('FAIL', name, e.message); rawShot(`${shots}/fail-${name}.png`); await back(); }
};

await scene('servers', L('The whole community in your pocket', 'Az egész közösség a zsebedben'), async () => {
  await sleep(1200); await shot('servers');
  await swipe(1700, 700); await swipe(700, 1700);
});
await scene('chat', L('Chat, checklists and reactions', 'Csevegés, ellenőrzőlisták, reakciók'), async () => {
  await channel(N.general);
  await swipe(700, 1700); await swipe(1700, 500);
  await shot('chat');
  await w.tap('.cl-item:not(.on)', '', 1800);
  await send(L('Hello from the phone 👋', 'Üdv a telefonról 👋'));
});
await scene('slash', L('Slash commands and bots', 'Perjeles parancsok és botok'), async () => {
  await channel(N.general);
  await w.type('#c-input', '/'); await sleep(1500); await shot('slash');
  await w.type('#c-input', 'roll 20'); await w.tap('#c-send', '', 3500);
  await shot('answer');
});
await scene('menu', L('Long press for every option', 'Hosszú nyomás minden lehetőséghez'), async () => {
  await tab('servers');
  const p = await w.locate('.m-row.m-chan', N.general);
  sh(`input swipe ${Math.round(p.x)} ${Math.round(p.y + 128)} ${Math.round(p.x)} ${Math.round(p.y + 128)} 900`);
  await sleep(2500); await shot('channel-menu'); await back();
});
await scene('player', L('Music keeps playing while you browse', 'A zene böngészés közben is szól'), async () => {
  await channel(N.music);
  await w.tap('.mp-card .mp-play', '', 3500); await shot('player');
  await back();
  await channel(N.general); await sleep(2500); await shot('miniplayer');
  await back();
  await channel(N.music); await w.tap('.mp-card [data-mp-act=stop]', '', 1000);
});
await scene('threads', L('Threads on the go', 'Szálak útközben'), async () => {
  await channel(N.dev); await w.tap('#m-threads', '', 2500); await shot('threads');
  await w.tap('.m-row, .list-row', N.thread, 3000); await shot('thread');
});
await scene('dm', L('Encrypted direct messages', 'Titkosított privát üzenetek'), async () => {
  await tab('messages'); await shot('messages');
  await w.tap('.m-row.m-dm', 'Priya', 2500);
  await send(L('Looks great, thank you!', 'Nagyon jó lett, köszi!'));
  await shot('dm');
});
await scene('notes', L('Private encrypted Notes', 'Privát, titkosított Jegyzetek'), async () => {
  await tab('servers'); await w.tap('#m-notes', '', 2500); await shot('notes');
});
await scene('voice', L('Voice and video calls', 'Hang- és videóhívások'), async () => {
  await channel(N.lounge); await shot('voice-lobby');
  await w.tap('#vc-join', '', 2500);
  const peers = spawn('node', ['peers.mjs'], { cwd: import.meta.dirname, stdio: 'ignore' });
  try {
    await sleep(16000); await shot('voice');
    await w.tap('#vc-soundboard', '', 2500); await shot('soundboard'); await w.tap('#vc-soundboard', '', 1200);
    await sleep(1500);
    await w.tap('#vc-leave', '', 1500);
  } finally { peers.kill(); }
});
await scene('notifications', L('Notifications in one place', 'Minden értesítés egy helyen'), async () => {
  await tab('notifications'); await sleep(1500); await shot('notifications');
});
await scene('you', L('Your profile, themes and settings', 'Profilod, témák és beállítások'), async () => {
  await tab('you'); await sleep(1500); await shot('you');
  await swipe(1700, 600); await shot('you2'); await swipe(600, 1700);
});

// Stills only, not part of the video.
if (only?.includes('extras')) {
  const row = (en, hu) => w.tap('button, .m-row', L(en, hu), 2200);
  for (const [name, fn] of [
    ['status', () => row('Status', 'Státusz')],
    ['profile', () => row('Profile', 'Profil')],
    ['notif', () => row('What notifies you', 'Mi értesítsen')],
  ]) {
    try { await home(); await tab('you'); await fn(); await shot(name); await back(); console.log('ok  ', name); }
    catch (e) { console.log('FAIL', name, e.message); rawShot(`${shots}/fail-${name}.png`); }
  }
  await home(); await channel(N.general);
  for (const cmd of ['/roll 20', '/secret']) {
    await w.type('#c-input', cmd); await w.tap('#c-send', '', 3500);
    if (await w.js('document.querySelector("#c-input").value')) await w.tap('#c-send', '', 3000);
  }
  await shot('answer');
  await w.tap('#c-sound', '', 2500); await shot('soundboard'); await back();
  await home(); await channel(N.afterDark); await shot('age-gate'); await back();
  sh(`am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '${L('Look at this recipe', 'Nézd ezt a receptet')}' com.meshcrowd.app`);
  await sleep(3500); await shot('share');
  console.log('ok   extras');
}

fs.writeFileSync(`${out}/marks.json`, JSON.stringify(marks));
w.close();
process.exit(0);
