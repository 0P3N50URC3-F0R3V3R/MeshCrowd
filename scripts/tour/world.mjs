// Seeds a demo community ("Nightowls") on a throwaway server and then stays up as the webhook
// receiver for the demo slash-command bot. Usage: node world.mjs  (TOUR_BASE defaults to :8099)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Client, BASE, sleep, L, N, LANG } from './lib.mjs';

const PEOPLE = [
  ['mara', 'Mara Voss'], ['kai', 'Kai Tanaka'], ['priya', 'Priya Nair'], ['jonas', 'Jonas Weber'],
  ['lena', 'Lena Fischer'], ['nova', 'Nova Reyes'], ['tomas', 'Tomas Silva'],
];
const HOOK_PORT = 8765;

const c = {};
for (const [u, d] of PEOPLE) { c[u] = new Client(u); await c[u].register(u, d); }
const mara = c.mara;

const AV = process.env.TOUR_AVATARS;
const STYLE = {
  mara: { nameEffect: 'gradient', bio: L('Builder of cozy corners. [#14b8a6]Night owl[/] by choice, **coffee** by necessity.', 'Kuckóépítő. Szabad akaratból [#14b8a6]éjjeli bagoly[/], kényszerből **kávéfüggő**.') },
  kai: { nameColor: '#f59e0b', bio: L('Shipping **Android** things. *Usually* in the Lounge.', '**Androidos** dolgokat gyártok. *Általában* a Társalgóban.') },
  priya: { nameEffect: 'glow', bio: L('Design, palettes and [#a78bfa]purple[/] everything.', 'Dizájn, színpaletták és minden, ami [#a78bfa]lila[/].') },
  nova: { nameEffect: 'rainbow', bio: L('Ideas machine. Ask me about the **soundboard**.', 'Ötletgyár. Kérdezz a **hangpultról**.') },
};
for (const [u] of PEOPLE) {
  if (AV && fs.existsSync(`${AV}/${u}.png`)) {
    const fd = new FormData();
    fd.append('avatar', new Blob([fs.readFileSync(`${AV}/${u}.png`)], { type: 'image/png' }), `${u}.png`);
    await c[u].req('POST', '/api/users/me/avatar', fd).catch((e) => console.log('avatar', u, e.message));
  }
  if (STYLE[u]) await c[u].patch('/api/users/me', STYLE[u]).catch((e) => console.log('style', u, e.message));
}

const { server } = await mara.post('/api/servers', { name: N.server, description: L('A cozy corner for builders, gamers and night owls.', 'Meleg kuckó építőknek, játékosoknak és éjjeli baglyoknak.'), visibility: 'private' });
const sid = server.id;
const detail0 = await mara.get(`/api/servers/${sid}`);
const inviteCode = detail0.server.invite_code;
for (const [u] of PEOPLE.slice(1)) await c[u].post('/api/servers/join', { inviteCode });

const cat = async (name) => (await mara.post(`/api/servers/${sid}/categories`, { name })).category;
const catInfo = await cat(L('Info', 'Infó'));
const catCom = await cat(L('Community', 'Közösség'));
const catBuild = await cat(L('Build', 'Műhely'));
const catVoice = await cat(L('Voice', 'Hang'));
const ch = async (name, type, categoryId, extra = {}) => (await mara.post(`/api/servers/${sid}/channels`, { name, type, categoryId, ...extra })).channel;

const general0 = detail0.channels.find((x) => x.name === 'general');
if (N.general !== 'general') await mara.patch(`/api/servers/${sid}/channels/${general0.id}`, { name: N.general });
await mara.patch(`/api/servers/${sid}/channels/${general0.id}`, { categoryId: catCom.id, topic: L('Hang out, say hi, share what you are up to.', 'Lógj velünk, köszönj be, meséld el, min dolgozol.') });
const welcome = await ch(N.welcome, 'readonly', catInfo.id, { topic: L('Start here.', 'Itt kezdd.') });
const news = await ch(N.news, 'announcement', catInfo.id, { topic: L('Server news from the team.', 'Szerverhírek a csapattól.') });
const memes = await ch(N.memes, 'public', catCom.id);
const music = await ch(N.music, 'public', catCom.id, { topic: L('What is on your playlist?', 'Mi szól most nálad?') });
const afterDark = await ch(N.afterDark, 'public', catCom.id, { nsfw: true, topic: L('Adults only.', 'Csak felnőtteknek.') });
const dev = await ch(N.dev, 'public', catBuild.id, { topic: L('Code, bugs, builds.', 'Kód, hibák, buildek.') });
const design = await ch(N.design, 'public', catBuild.id);
const ideas = await ch(N.ideas, 'forum', catBuild.id);
const lounge = await ch(N.lounge, 'voice', catVoice.id, { voiceQuality: 'high' });
const game = await ch(N.game, 'voice', catVoice.id);
const town = await ch(N.town, 'stage', catVoice.id);

await mara.put(`/api/servers/${sid}/channels/${general0.id}/seen`, { limit: 10 }).catch((e) => console.log('seen', e.message));
await mara.get(`/api/servers/${sid}`);
const role = async (name, color, permissions, iconEmoji) => {
  const r = (await mara.post(`/api/servers/${sid}/roles`, { name, color, permissions })).role;
  if (iconEmoji) await mara.patch(`/api/servers/${sid}/roles/${r.id}`, { iconEmoji });
  return r;
};
const builder = await role(L('Builder', 'Építő'), '#2ecc71', 3 | 2048, '🛠️');
const admin = await role('Admin', '#e74c3c', 4095 & ~4096 | 8192 | 16384, '🛡️');
const mod = await role(L('Moderator', 'Moderátor'), '#e67e22', 3 | 4 | 16384, '🔨');
const give = (u, r) => mara.put(`/api/servers/${sid}/members/${c[u].user.id}/roles/${r.id}`);
await give('mara', admin); await give('kai', builder); await give('priya', builder); await give('lena', mod);
await mara.patch(`/api/servers/${sid}/members/${c.kai.user.id}/nickname`, { nickname: 'Kai Tanaka' }).catch(() => {});

const wav = (freq, secs) => {
  const rate = 8000; const n = Math.floor(rate * secs); const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freq * i / rate) * 9000 * (1 - i / n)), 44 + i * 2);
  return buf;
};
for (const [name, emoji, freq] of [['Airhorn', '📯', 660], ['Drumroll', '🥁', 220], ['Tada', '🎉', 880], ['Sad_trombone', '🎺', 330]]) {
  const fd = new FormData();
  fd.append('name', name); fd.append('emoji', emoji);
  fd.append('audio', new Blob([wav(freq, 0.5)], { type: 'audio/wav' }), `${name}.wav`);
  await mara.req('POST', `/api/servers/${sid}/sounds`, fd);
}

const say = async (u, channel, content, extra = {}) => (await c[u].post(`/api/servers/${sid}/channels/${channel.id}/messages`, { content, ...extra })).message;
const react = (u, m, emoji) => c[u].put(`/api/messages/${m.id}/reactions/${encodeURIComponent(emoji)}`);

await say('mara', welcome, L('**Welcome to Nightowls!** Be kind, keep it fun, and read the pinned rules in #announcements.', '**Üdv az Éjjeli Baglyoknál!** Legyetek kedvesek, érezzétek jól magatokat, és olvassátok el a szabályokat a #hírek csatornán.'));
const rules = await say('mara', news, L('**Rules of the nest**\n1. Be kind.\n2. No spam.\n3. Voice channels are for chatting, not shouting.\n\nFriday: game night at 20:00 in the Game night room.', '**A fészek szabályai**\n1. Légy kedves.\n2. Nincs spam.\n3. A hangcsatorna beszélgetésre való, nem ordítozásra.\n\nPéntek: játékest 20:00-kor a Játékest szobában.'));
await mara.put(`/api/messages/${rules.id}/pin`).catch(() => {});
for (const u of ['kai', 'priya', 'jonas', 'lena']) await react(u, rules, '👍');
await react('nova', rules, '🎉');

await say('kai', general0, L('Morning, owls! Anyone up for a quick build review later?', 'Reggelt, baglyok! Ki ér rá később egy gyors build-átnézésre?'));
await sleep(150);
await say('priya', general0, L('Count me in. I just pushed the new dark theme, it looks great on the phone too.', 'Benne vagyok. Most töltöttem fel az új sötét témát, telefonon is jól mutat.'));
const photo = await say('jonas', general0, L('Back in 10, coffee run. Save me a seat!', '10 perc és jövök, kávéért ugrok. Tartsatok helyet!'));
await react('mara', photo, '☕'); await react('kai', photo, '😄');
await say('lena', general0, L('Reminder: **game night** is on Friday at 20:00. Bring snacks and good vibes.', 'Emlékeztető: a **játékest** pénteken 20:00-kor lesz. Hozzatok rágcsát és jókedvet.'));
const nice = await say('mara', general0, L('Love this crew. Since we are all here: `/roll` works now, try it!', 'Imádom ezt a csapatot. Ha már itt vagytok: működik a `/roll`, próbáljátok ki!'));
for (const u of ['kai', 'priya', 'lena', 'tomas']) await react(u, nice, '❤️');
await say('tomas', general0, L('Rolling for initiative, I have a good feeling about this one.', 'Dobok a kezdeményezésre, jó előérzetem van.'));
await say('nova', general0, L('> Love this crew.\nSame. Also the new voice layout is so much better.', '> Imádom ezt a csapatot.\nÉn is. És az új hangnézet sokkal jobb.'), { replyToMessageId: nice.id });

await say('kai', memes, L('when the build passes on the first try', 'amikor a build elsőre átmegy'));
const poll = await c.priya.post('/api/polls', { scopeType: 'channel', scopeId: music.id, question: L('Best coding music?', 'Mi a legjobb zene kódoláshoz?'), options: ['Lo-fi', 'Synthwave', 'Metal', L('Silence', 'Csend')], multiSelect: false });
await c.kai.put(`/api/polls/${poll.message.poll.id}/vote/${poll.message.poll.options[1].id}`).catch(() => {});
await say('lena', music, L('Currently looping a synthwave mix, 3 hours deep.', 'Három órája ugyanaz a synthwave mix megy körbe.'));

const m1 = await say('kai', dev, L('The new Android voice screen is live. Tiles are bigger and the divider is draggable on desktop.', 'Kint van az új androidos hangképernyő. Nagyobbak a csempék, asztali gépen pedig húzható az elválasztó.'));
await react('priya', m1, '🔥'); await react('mara', m1, '🚀');
await say('priya', dev, L('Tested on the emulator: two columns, scrolls fine with a bunch of people in the room.', 'Kipróbáltam emulátoron: két oszlop, sok emberrel is simán görög.'));
const th = await c.mara.post(`/api/servers/${sid}/channels/${dev.id}/threads`, { title: N.thread, content: L('Drop any layout feedback here so it stays in one place.', 'Ide írjátok az észrevételeket, hogy egy helyen legyen.'), parentMessageId: m1.id });
await c.kai.post(`/api/servers/${sid}/channels/${dev.id}/threads/${th.thread.id}/messages`, { content: L('Could the divider remember its position per device?', 'Meg tudná jegyezni az elválasztó a helyét eszközönként?') });
await c.mara.post(`/api/servers/${sid}/channels/${dev.id}/threads/${th.thread.id}/messages`, { content: L('It does, saved in the browser. Nice catch though.', 'Megjegyzi, a böngésző tárolja. Jó észrevétel azért.') });
await say('priya', design, L('New palette draft: teal brand, soft slate backgrounds. Thoughts?', 'Új paletta-vázlat: türkiz márkaszín, lágy palaszürke háttér. Vélemény?'));
for (const [t, b] of [[L('Shared soundboard clips', 'Közös hangpult-klipek'), L('Let every server upload short clips and trigger them in voice.', 'Minden szerver tölthessen fel rövid klipeket, amiket hívás közben le lehet játszani.')], [L('Dark/light schedule', 'Sötét/világos ütemezés'), L('Switch the theme automatically at sunset.', 'Naplementekor váltson témát magától.')]]) {
  await c.nova.post(`/api/servers/${sid}/channels/${ideas.id}/threads`, { title: t, content: b });
}

// Friends and DMs for the DM scenes
for (const u of ['kai', 'priya']) { await c[u].post('/api/friends/request', { username: 'mara' }); await mara.post(`/api/friends/${c[u].user.id}/accept`); }
await c.jonas.post('/api/friends/request', { username: 'mara' });
const dm = (await mara.post('/api/dms', { userId: c.kai.user.id })).dmId;
await c.kai.post(`/api/dms/${dm}/messages`, { content: L('Hey! Want to test the call quality before Friday?', 'Szia! Kipróbáljuk péntek előtt a hívás minőségét?') });
await mara.post(`/api/dms/${dm}/messages`, { content: L('Sure, give me five minutes. Hop into Lounge when ready.', 'Persze, adj öt percet. Gyere a Társalgóba, ha kész vagy.') });
const dm2 = (await mara.post('/api/dms', { userId: c.priya.user.id })).dmId;
await c.priya.post(`/api/dms/${dm2}/messages`, { content: L('Sent you the palette file 🎨', 'Átküldtem a palettafájlt 🎨') });

// Slash-command bot: a webhook receiver that answers /roll and /coinflip
const botRes = await mara.post(`/api/servers/${sid}/bots`, { displayName: 'Dicey', persona: '', mentionEnabled: false });
const bot = botRes.bot;
const tok = (await mara.post(`/api/servers/${sid}/bots/${bot.id}/token`)).token;
const secret = (await mara.post(`/api/servers/${sid}/bots/${bot.id}/webhook/secret`)).secret;
await mara.patch(`/api/servers/${sid}/bots/${bot.id}`, { webhookUrl: `http://127.0.0.1:${HOOK_PORT}/hook`, webhookScope: 'mention', webhookEnabled: true });
const botReq = (m, p, b) => fetch(BASE + p, { method: m, headers: { authorization: `Bot ${tok}`, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }).then((r) => r.json());
await botReq('PUT', '/api/bot/commands', { commands: [
  { name: 'roll', description: L('Roll a die', 'Dobókocka'), options: [{ name: 'sides', description: L('Number of sides', 'Oldalak száma'), type: 'integer' }] },
  { name: 'coinflip', description: L('Flip a coin', 'Pénzfeldobás') },
  { name: 'secret', description: L('A private answer only you can see', 'Privát válasz, amit csak te látsz') },
] });

// Newer features: own name style for everyone, seen-by, photo, song, checklist, group DM
const roles = (await mara.get(`/api/servers/${sid}`)).roles;
const everyone = roles.find((r) => r.name === '@everyone');
await mara.patch(`/api/servers/${sid}/roles/${everyone.id}`, { permissions: everyone.permissions | (1 << 20) }).catch((e) => console.log('everyone', e.message));

const assets = process.env.TOUR_ASSETS;
const sendFile = async (u, channel, content, file, type, name) => {
  const fd = new FormData();
  fd.append('content', content);
  fd.append('files', new Blob([fs.readFileSync(file)], { type }), name);
  await c[u].req('POST', `/api/servers/${sid}/channels/${channel.id}/messages`, fd).catch((e) => console.log('file', name, e.message));
};
if (assets) {
  await sendFile('jonas', memes, L('View from the office window today', 'Ma ez a kilátás az irodaablakból'), `${assets}/earth.jpg`, 'image/jpeg', 'earthrise.jpg');
  await sendFile('nova', music, L('New calm one for late nights 🎧', 'Új nyugis szám késő estékre 🎧'), `${assets}/song.mp3`, 'audio/mpeg', 'still-water.mp3');
}
await mara.post('/api/checklists', { scopeType: 'channel', scopeId: general0.id, title: L('Game night shopping', 'Játékest bevásárlás'), items: L(['Snacks', 'Drinks', 'Extra controller', 'Pizza order'], ['Rágcsa', 'Üdítő', 'Pót kontroller', 'Pizzarendelés']) })
  .then(async ({ message }) => {
    const list = message.checklist;
    if (!list) return console.log('no list', Object.keys(message));
    for (const it of list.items.slice(0, 2)) await mara.put(`/api/checklists/${list.id}/items/${it.id}/check`);
  }).catch((e) => console.log('checklist', e.message));
const last = (await mara.get(`/api/servers/${sid}/channels/${general0.id}/messages`)).messages.at(-1);
for (const u of ['priya', 'kai', 'lena']) await c[u].put(`/api/read-state/channel/${general0.id}`, { messageId: last.id }).catch((e) => console.log('read', e.message));
await mara.post('/api/dms/group', { userIds: [c.kai.user.id, c.priya.user.id], name: N.group })
  .then(({ dmId }) => c.priya.post(`/api/dms/${dmId}/messages`, { content: L('Who brings the projector?', 'Ki hozza a projektort?') }))
  .catch((e) => console.log('group', e.message));

const sp = `/api/servers/${sid}`;
const seed = (label, p) => p.catch((e) => console.log(label, e.message));
for (const rule of [
  { name: L('No invite spam', 'Nincs reklám'), kind: 'links', config: { mode: 'blocklist', domains: ['spam.example'] } },
  { name: L('Blocked words', 'Tiltott szavak'), kind: 'keywords', config: { words: [L('scam', 'átverés'), 'free nitro'] } },
  { name: L('Mass mentions', 'Tömeges említés'), kind: 'mentions', config: { max: 5 } },
  { name: L('Flood protection', 'Árvízvédelem'), kind: 'spam', config: {} },
]) await seed('automod', mara.post(`${sp}/automod/rules`, rule));
const gamer = await role(L('Gamer', 'Játékos'), '#3498db', 3, '🎮');
for (const [emoji, r] of [['🎮', gamer], ['🛠️', builder]]) {
  await seed('reaction', mara.post(`${sp}/reaction-roles`, { channelId: news.id, messageId: rules.id, emoji, roleId: r.id }));
}
await seed('invite', mara.post(`${sp}/invites`, { maxUses: 25, expiresInSeconds: 604800 }));
await seed('invite', mara.post(`${sp}/invites`, { maxUses: 100, expiresInSeconds: 86400 }));
await seed('vanity', mara.put(`${sp}/invites/vanity`, { code: L('nightowls', 'ejjeli-baglyok') }));
await seed('onboarding', mara.put(`${sp}/onboarding`, {
  enabled: false,
  rules: L('1. Be kind.\n2. No spam.\n3. Voice channels are for chatting, not shouting.', '1. Légy kedves.\n2. Nincs spam.\n3. A hangcsatorna beszélgetésre való, nem ordítozásra.'),
  questions: [{ title: L('What brings you here?', 'Mi hozott ide?'), multi: true, options: [{ label: L('Games', 'Játék'), roleId: gamer.id }, { label: L('Building things', 'Alkotás'), roleId: builder.id }, { label: L('Music', 'Zene') }] }],
}));

http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (d) => chunks.push(d));
  req.on('end', async () => {
    res.writeHead(200).end('ok');
    let ev; try { ev = JSON.parse(Buffer.concat(chunks).toString()); } catch { return; }
    if (ev.type !== 'command') return;
    const id = ev.interaction.id;
    const who = ev.user.displayName;
    if (ev.command === 'roll') await botReq('POST', `/api/bot/interactions/${id}/respond`, { content: `${who} ${L('rolled a', 'dobása:')} **${1 + crypto.randomInt(ev.options?.sides || 6)}** (d${ev.options?.sides || 6})` });
    else if (ev.command === 'coinflip') await botReq('POST', `/api/bot/interactions/${id}/respond`, { content: `${who} ${L('flipped a coin', 'pénzt dobott')}: **${crypto.randomInt(2) ? L('heads', 'fej') : L('tails', 'írás')}**` });
    else await botReq('POST', `/api/bot/interactions/${id}/respond`, { content: L('Psst, only you can see this message.', 'Psszt, ezt az üzenetet csak te látod.'), ephemeral: true });
  });
}).listen(HOOK_PORT, '127.0.0.1');

fs.writeFileSync(new URL('./world.json', import.meta.url), JSON.stringify({ sid, general: general0.id, lounge: lounge.id, town: town.id, inviteCode, password: 'tourpass123', afterDark: afterDark.id, dev: dev.id, music: music.id }, null, 1));
console.log('world ready', sid);
