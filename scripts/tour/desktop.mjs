// Records the desktop tour. Usage: node desktop.mjs <outDir> [en|hu] [shotsDir]
// Needs the seeded server from world.mjs. Peers stay logged in from a second headless browser so
// the member list shows presence, and some of them join voice so the voice scenes show a real room.
import fs from 'node:fs';
import { launch, Actor } from './rec.mjs';
import { BASE, sleep, PASSWORD, L, N } from './lib.mjs';

const outDir = process.argv[2];
const lang = process.argv[3] || 'en';
const shots = process.argv[4];
fs.mkdirSync(outDir, { recursive: true });
if ((process.env.TOUR_LANG || 'en') !== lang) throw new Error('TOUR_LANG must match the lang argument');
const shot = async (page, name) => {
  if (!shots) return;
  const hide = await page.addStyleTag({ content: '#tour-cap,.toast-stack{visibility:hidden!important}' });
  await page.screenshot({ path: `${shots}/${name}.png` });
  await hide.evaluate((e) => e.remove());
};

async function login(page, user) {
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/') && !r.url().endsWith('/me')) console.log(user, r.status(), r.url()); });
  page.on('pageerror', (e) => console.log(user, 'pageerror', e.message));
  await page.goto(BASE + '/');
  await page.waitForSelector('#f-username');
  await page.fill('#f-username', user); await page.fill('#f-password', PASSWORD);
  await page.press('#f-password', 'Enter');
  await page.waitForSelector('.auth-screen', { state: 'detached' }).catch(async (e) => { await page.screenshot({ path: `${shots}/fail-login-${user}.png` }); throw e; });
  await sleep(1200);
}
const openChannel = async (page, name) => {
  await page.locator('#sh-channel-list').getByText(name, { exact: true }).first().click();
};

// ---- peers ----
const peers = await launch({ width: 1000, height: 700, headless: true, video: false });
const CAMS = process.env.TOUR_CAMS;
const extra = [];
async function startPeer(user, { voice = false, camera = false } = {}) {
  let br = peers.browser;
  if (camera && CAMS) { br = (await launch({ width: 1000, height: 700, headless: true, video: false, cam: `${CAMS}/${user}.mjpeg` })).browser; extra.push(br); }
  const ctx = await br.newContext({ viewport: { width: 1000, height: 700 }, permissions: ['microphone', 'camera'], locale: process.env.TOUR_LANG === 'hu' ? 'hu-HU' : 'en-US' });
  await ctx.addInitScript((l) => localStorage.setItem('dismesh_lang', l), process.env.TOUR_LANG || 'en');
  const p = await ctx.newPage();
  await login(p, user);
  await p.locator('[data-server]').first().click();
  if (voice) {
    await p.locator('#sh-channel-list').getByText(N.lounge, { exact: true }).first().click();
    await p.click('#vc-join'); await sleep(1500);
    if (camera) await p.click('#vc-camera');
  }
  return p;
}
for (const u of ['jonas', 'lena', 'nova', 'tomas']) await startPeer(u);

// ---- main recording ----
const { browser, ctx, page } = await launch({ width: 1280, height: 720, videoDir: outDir, lang, cam: process.env.TOUR_CAMS ? `${process.env.TOUR_CAMS}/mara.mjpeg` : null });
const t0 = Date.now();
const a = new Actor(page);
const marks = [];
const caption = (text) => page.evaluate((txt) => {
  let d = document.getElementById('tour-cap');
  if (!d) {
    d = document.createElement('div'); d.id = 'tour-cap';
    d.style.cssText = 'position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:2147483640;pointer-events:none;background:rgba(9,14,24,.88);color:#fff;font:600 19px/1.3 system-ui,sans-serif;padding:11px 22px;border-radius:999px;border:1px solid #14b8a6;white-space:nowrap;box-shadow:0 8px 30px rgba(0,0,0,.45)';
    document.body.append(d);
  }
  d.textContent = txt; d.style.display = txt ? '' : 'none';
}, text);
const scene = async (name, title, fn) => {
  const t = Date.now();
  try {
    await caption(title);
    await fn();
    marks.push({ name, start: (t - t0) / 1000, end: (Date.now() - t0) / 1000 });
    console.log(`ok   ${name} ${((Date.now() - t) / 1000).toFixed(0)}s`);
  } catch (e) {
    console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`); await shot(page, `fail-${name}`);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  }
};
const esc = async (n = 600) => { await page.keyboard.press('Escape'); await sleep(n); };
const enter = async (n = 2200) => { await page.keyboard.press('Enter'); await sleep(n); };
const settingsTab = async (en, hu) => a.click(`.snav-item >> text="${L(en, hu)}"`, 1500);

await page.goto(BASE + '/');
await page.waitForSelector('#f-username');
await scene('login', L('Your own server, your own community', 'Saját szerver, saját közösség'), async () => {
  await sleep(1500);
  await a.type('#f-username', 'mara');
  await a.type('#f-password', PASSWORD, 60);
  await a.click('#auth-submit', 1500);
  await page.waitForSelector('.auth-screen', { state: 'detached' });
  await sleep(2000);
  await shot(page, 'home');
});

await scene('friends-dm', L('Friends, requests and encrypted direct messages', 'Barátok, jelölések és titkosított privát üzenetek'), async () => {
  await a.click('#nav-friends', 2200);
  await shot(page, 'friends');
  await a.click('#hs-dm-list >> text=Kai Tanaka >> nth=0', 2200);
  await shot(page, 'dm');
  await a.type('#composer-input', L('Sounds good, see you in the lounge! :tada:', 'Rendben, találkozunk a Társalgóban! :tada:'), 40);
  await enter();
  await a.click(`#hs-dm-list >> text=${N.group}`, 2200);
  await shot(page, 'group-dm');
});

await scene('server-general', L('Channels, checklists, reactions and "Seen by"', 'Csatornák, ellenőrzőlisták, reakciók és „Látta”'), async () => {
  await a.click('[data-server]', 1800);
  await openChannel(page, N.general);
  await sleep(2500);
  await shot(page, 'general');
  await a.scroll('#msg-scroll', -600, 14, 1500);
  await a.scroll('#msg-scroll', 900, 14, 1500);
  await a.click('#msg-list >> text=' + L('Extra controller', 'Pót kontroller'), 1500).catch(() => {});
  await a.scroll('#msg-scroll', 900, 6, 800);
  await shot(page, 'checklist');
  await a.click('[data-seen]', 1800).then(() => shot(page, 'seen-by')).catch(() => {});
  await esc(600);
});

await scene('emoji-slash', L('Emoji, mentions and slash commands', 'Emojik, említések és perjeles parancsok'), async () => {
  await a.click('#btn-emoji', 1800);
  await shot(page, 'emoji');
  await esc(500);
  await a.click('#composer-input', 300);
  await page.keyboard.type('/', { delay: 100 }); await sleep(1800);
  await shot(page, 'slash');
  await page.keyboard.type('roll 20', { delay: 80 }); await sleep(900);
  await enter(2800);
  await shot(page, 'slash-answer');
});

await scene('threads', L('Threads keep side topics tidy', 'A szálak rendben tartják a mellékszálakat'), async () => {
  await openChannel(page, N.dev);
  await sleep(1500);
  await a.click('#threads-btn', 2000);
  await a.click(`#s-members >> text=${N.thread}`, 2800);
  await shot(page, 'thread');
});

await scene('search', L('Search across your whole history', 'Keresés a teljes előzményben'), async () => {
  await openChannel(page, N.news);
  await sleep(1200);
  await a.click('#search-btn', 900);
  await page.keyboard.type(L('game night', 'játékest'), { delay: 80 }); await enter(2500);
  await shot(page, 'search');
  await a.click('#search-btn', 700);
});

await scene('forum-poll', L('Forum channels and polls', 'Fórumcsatornák és szavazások'), async () => {
  await openChannel(page, N.ideas);
  await sleep(2500);
  await shot(page, 'forum');
  await openChannel(page, N.music);
  await sleep(2000);
  await shot(page, 'poll');
});

await scene('player', L('Built-in music player that keeps playing while you browse', 'Beépített zenelejátszó, ami böngészés közben is szól'), async () => {
  await openChannel(page, N.music);
  await a.scroll('#msg-scroll', 900, 6, 600);
  await a.click('.mp-card .mp-play', 3500);
  await shot(page, 'music-player');
  await openChannel(page, N.general);
  await sleep(3500);
  await shot(page, 'mini-player');
  await openChannel(page, N.music);
  await sleep(800);
  await a.click('.mp-card [data-mp-act="stop"]', 800);
});

await scene('age-gate', L('Age-restricted channels', 'Korhatáros csatornák'), async () => {
  await openChannel(page, N.afterDark);
  await sleep(2200);
  await shot(page, 'agegate');
  await a.click('.age-gate .btn-primary', 1800);
});

await scene('voice-settings', L('Voice settings: noise suppression, push-to-talk, spatial audio', 'Hangbeállítások: zajszűrés, push-to-talk, térhatású hang'), async () => {
  await a.click('#ub-settings', 1800);
  await settingsTab('Voice & Video', 'Hang és videó');
  await shot(page, 'settings-voice');
  await a.scroll('#f-spatial', 250, 8, 500);
  await a.click('#f-spatial', 1500);
  await shot(page, 'settings-spatial');
  await esc(900);
});

await scene('voice', L('Crystal-clear voice and video calls', 'Tiszta hang- és videóhívások'), async () => {
  await openChannel(page, N.lounge);
  await sleep(1200);
  await a.click('#toggle-members', 500);
  await a.click('#vc-join', 1500);
  const kai = await startPeer('kai', { voice: true, camera: true });
  const priya = await startPeer('priya', { voice: true, camera: true });
  const nova = await startPeer('nova', { voice: true, camera: true });
  await a.click('#vc-camera', 3000);
  const sp = await page.locator('#voice-splitter').boundingBox();
  const cx = sp.x + sp.width / 2;
  await a.drag({ x: cx, y: sp.y + 4 }, { x: cx, y: sp.y + 250 });
  await sleep(3000);
  await shot(page, 'voice-call');
  await caption(L('Spatial audio: place people around you', 'Térhatású hang: helyezd el magad körül a többieket'));
  await a.click('#vc-spatial', 2200);
  await shot(page, 'spatial-map');
  const people = page.locator('.spatial-person');
  const map = await page.locator('#sp-map').boundingBox();
  const to = [[0.18, 0.3], [0.82, 0.35], [0.5, 0.86]];
  for (let i = 0; i < 2; i++) {
    const b = await people.nth(i).boundingBox();
    await a.drag({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: map.x + map.width * to[i][0], y: map.y + map.height * to[i][1] });
  }
  await sleep(1500);
  await shot(page, 'spatial-map-moved');
  await esc(900);
  await caption(L('Soundboard and shared whiteboard', 'Hangpult és közös tábla'));
  await a.click('#vc-soundboard', 2000);
  await shot(page, 'soundboard');
  await esc(500);
  await a.click('#vc-whiteboard', 1800).then(() => shot(page, 'whiteboard')).catch(() => {});
  await a.click('#vc-whiteboard', 500).catch(() => {});
  await a.click('#vc-leave', 1200);
  await a.click('#toggle-members', 600);
  for (const p of [kai, priya, nova]) await p.context().close();
});

await scene('stage', L('Stage channels for talks and events', 'Színpadcsatornák előadásokhoz és eseményekhez'), async () => {
  await openChannel(page, N.town);
  await sleep(1500);
  await a.click('#vc-join', 2200);
  await shot(page, 'stage');
  await a.click('#vc-leave', 1000);
});

await scene('notes', L('Private, end-to-end encrypted Notes', 'Privát, végpontok között titkosított Jegyzetek'), async () => {
  await openChannel(page, N.general);
  await a.click('[data-notes]', 2500);
  await a.type('#notes-input', L('Remember: bring the projector on Friday', 'Ne felejtsd: pénteken vidd a projektort'), 40);
  await enter(2000);
  await shot(page, 'notes');
});

await scene('profile', L('Profiles with name effects and bios', 'Profilok névhatásokkal és bemutatkozással'), async () => {
  await openChannel(page, N.general);
  await sleep(1000);
  await a.click('.member-item:has-text("Priya")', 2600);
  await shot(page, 'profile');
  await esc(700);
});

await scene('themes', L('Make it yours: themes and a visual theme editor', 'Szabd a magadéra: témák és vizuális témaszerkesztő'), async () => {
  await a.click('#ub-settings', 1500);
  await settingsTab('Appearance', 'Megjelenés');
  await shot(page, 'appearance');
  for (const [i, n] of [[1, 'light'], [2, 'purple'], [3, 'forest'], [4, 'sunset'], [6, 'aurora'], [11, 'synthwave'], [0, 'dark']]) {
    await a.click(`.theme-preset-btn >> nth=${i}`, 1100);
    await esc(500);
    await shot(page, `theme-${n}`);
    await a.click('#ub-settings', 500);
    await settingsTab('Appearance', 'Megjelenés');
  }
  await a.click('#f-theme-editor', 2200);
  await shot(page, 'theme-editor');
  await a.click('.te-side', 1200).catch(() => {});
  await a.click('.te-pop-btns', 1200).catch(() => {});
  await shot(page, 'theme-editor-picked');
  await esc(800);
  await esc(800);
});

await scene('server-settings', L('Run it your way: roles, AutoMod, insights', 'Te irányítasz: szerepek, AutoMod, statisztikák'), async () => {
  await openChannel(page, N.general);
  await a.click('#sh-header', 1000);
  await a.click(`text=${L('Server Settings', 'Szerver beállításai')}`, 1800);
  await shot(page, 'ss-0');
  const tabs = await page.locator('.snav-item').allTextContents();
  console.log('tabs', JSON.stringify(tabs.map((x) => x.trim())));
  for (let i = 1; i < tabs.length; i++) {
    if (/delete|leave|törl|elhagy/i.test(tabs[i])) continue;
    await a.click(`.snav-item >> nth=${i}`, 900);
    await shot(page, `ss-${i}`);
  }
  await esc(800);
});

await caption('');
await sleep(800);
const video = page.video();
await ctx.close();
const vp = await video.path();
fs.renameSync(vp, `${outDir}/tour-desktop-${lang}.webm`);
fs.writeFileSync(`${outDir}/tour-desktop-${lang}.json`, JSON.stringify(marks));
await browser.close(); await peers.browser.close();
for (const b of extra) await b.close();
console.log('saved', `${outDir}/tour-desktop-${lang}.webm`);
