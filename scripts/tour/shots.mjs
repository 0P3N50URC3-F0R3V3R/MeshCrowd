// Desktop stills the tour video does not cover. Usage: TOUR_LANG=en|hu node shots.mjs <outDir>
// Needs the freshly seeded server (world.mjs). It changes onboarding, so run it last.
import fs from 'node:fs';
import { launch } from './rec.mjs';
import { BASE, sleep, PASSWORD, Client, L, N, LANG } from './lib.mjs';

const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const { sid, general } = JSON.parse(fs.readFileSync(new URL('./world.json', import.meta.url)));
const { browser, ctx, page } = await launch({ width: 1280, height: 720, video: false, headless: true, lang: LANG });

const shot = async (n) => {
  const hide = await page.addStyleTag({ content: '.toast-stack{visibility:hidden!important}' });
  await page.screenshot({ path: `${out}/${n}.png` });
  await hide.evaluate((e) => e.remove());
};
const step = async (n, fn) => {
  try { await fn(); console.log('ok  ', n); }
  catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); await shot(`fail-${n}`); }
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await sleep(700);
};
const click = async (sel, ms = 1200) => { await page.locator(sel).first().click({ timeout: 8000 }); await sleep(ms); };
const snav = (en, hu) => click(`.snav-item >> text="${L(en, hu)}"`);
const open = (n) => page.locator('#sh-channel-list').getByText(n, { exact: true }).first().click().then(() => sleep(1800));
const login = async (user) => {
  await page.goto(BASE + '/'); await page.waitForSelector('#f-username');
  await page.fill('#f-username', user); await page.fill('#f-password', PASSWORD); await page.press('#f-password', 'Enter');
  await page.waitForSelector('.auth-screen', { state: 'detached' }); await sleep(2000);
};

await login('mara');
await step('instance', async () => {
  await page.evaluate(async (body) => {
    const r = await fetch('/api/admin/instance', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
  }, { name: N.server, description: L('A cozy corner for builders, gamers and night owls.', 'Meleg kuckó építőknek, játékosoknak és éjjeli baglyoknak.') });
  const anon = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: LANG === 'hu' ? 'hu-HU' : 'en-US' });
  await anon.addInitScript((l) => localStorage.setItem('dismesh_lang', l), LANG);
  await anon.goto(BASE + '/'); await anon.waitForSelector('#f-username'); await sleep(1500);
  await anon.screenshot({ path: `${out}/login.png` }); await anon.close();
});
await click('[data-server]', 1500);

await step('slash-answer', async () => {
  await open(N.general);
  for (const cmd of ['/roll 20', '/secret']) {
    await page.fill('#composer-input', cmd); await sleep(900);
    await page.keyboard.press('Enter'); await sleep(900);
    if (await page.inputValue('#composer-input')) await page.keyboard.press('Enter');
    await sleep(3000);
  }
  await shot('slash-answer');
});
await step('chat-dev', async () => { await open(N.dev); await shot('chat-dev'); });
await step('emoji-recents', async () => {
  await open(N.general);
  for (const i of [3, 12, 20, 33, 7]) { await click('#btn-emoji', 700); await page.locator('.emoji-picker button, [class*=emoji] button >> visible=true').nth(i + 12).click().catch(() => {}); await sleep(300); await page.keyboard.press('Escape'); }
  await click('#btn-emoji', 900); await shot('emoji-recents');
  await page.fill('#composer-input', '');
});
await step('chatfont', async () => {
  await click('#ub-settings'); await snav('Appearance', 'Megjelenés');
  await page.locator('#f-chat-font').scrollIntoViewIfNeeded(); await sleep(500);
  await shot('appearance-chatfont');
});
await step('restrictions', async () => {
  await open(N.general);
  await click('#sh-header', 800);
  await click(`text=${L('Server Settings', 'Szerver beállításai')}`, 1500);
  await click('.snav-item >> nth=14', 1500);
  await page.locator('.list-row', { hasText: 'Jonas' }).locator('[data-menu]').click(); await sleep(900);
  const item = page.locator(`text=${L('Restrictions', 'Korlátozások')}`).first();
  await item.hover(); await item.click().catch(() => {}); await sleep(900);
  await shot('restrictions');
});
await step('account', async () => {
  await click('#ub-settings');
  await shot('account');
  await snav('Status', 'Állapot').catch(() => click('.snav-item >> nth=1'));
  await shot('status');
  await click('.snav-item >> nth=2', 1800);
  await shot('notif-grid');
});
await step('admin', async () => {
  await click('#ub-settings');
  await click(`.snav-item >> text=${L('Admin Panel', 'Admin felület')}`, 1500);
  await shot('admin-overview');
  await click('[data-tab=instance]', 1500);
  await shot('admin-instance');
});
await step('schedule', async () => {
  await open(N.general);
  await page.fill('#composer-input', L('See you all on Friday!', 'Pénteken találkozunk!'));
  await click('#btn-schedule', 1500);
  await shot('schedule');
  await page.fill('#composer-input', '').catch(() => {});
});
await step('msgmenu', async () => {
  await open(N.general);
  await page.locator('#msg-list > * >> nth=-3').click({ button: 'right' }); await sleep(1000);
  await shot('msg-menu');
});
await step('notes-storage', async () => {
  await click('[data-notes]', 1800);
  await click('#notes-quota', 1500);
  await shot('notes-storage');
});
await step('protection', async () => {
  await open(N.general);
  await click('#sh-header', 800);
  await click(`text=${L('Server Settings', 'Szerver beállításai')}`, 1500);
  await click('.snav-item >> nth=13', 1500);
  await click(`[data-edit="${general}"]`, 1500);
  await page.locator('#c-protect-field').scrollIntoViewIfNeeded();
  await sleep(600);
  await shot('channel-protection');
});
await step('onboarding', async () => {
  const mara = new Client('mara');
  await mara.post('/api/auth/login', { username: 'mara', password: PASSWORD }).catch(() => {});
  await page.evaluate(async ([s, body]) => {
    const r = await fetch(`/api/servers/${s}/onboarding`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
  }, [sid, {
    enabled: true,
    rules: L('1. Be kind.\n2. No spam.\n3. Voice channels are for chatting, not shouting.', '1. Légy kedves.\n2. Nincs spam.\n3. A hangcsatorna beszélgetésre való, nem ordítozásra.'),
    questions: [{ title: L('What brings you here?', 'Mi hozott ide?'), multi: true, options: [{ label: L('Games', 'Játék') }, { label: L('Building things', 'Alkotás') }, { label: L('Music', 'Zene') }] }],
  }]);
  const invite = JSON.parse(fs.readFileSync(new URL('./world.json', import.meta.url))).inviteCode;
  const newbie = new Client('robin');
  await newbie.register('robin', 'Robin Hale');
  await newbie.post('/api/servers/join', { inviteCode: invite });
  await ctx.clearCookies();
  await page.evaluate(() => { localStorage.clear(); indexedDB.databases().then((d) => d.forEach((x) => indexedDB.deleteDatabase(x.name))); });
  await page.evaluate((l) => localStorage.setItem('dismesh_lang', l), LANG);
  await login('robin');
  await click('[data-server]', 2500);
  await shot('onboarding');
});
await browser.close();
process.exit(0);
