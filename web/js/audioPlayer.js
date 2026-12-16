// The one music player of the page. Cards in message lists are only remote controls, so a list repaint
// or a channel switch never touches the song.
import { escapeHtml } from './utils.js';
import { t } from './i18n.js';
import { icons } from './icons.js';
import { bus } from './bus.js';
import { formatClock, stopVoicePlayback, onVoicePlay } from './voiceMessage.js';
import { nextIndex, keepPlaying } from './audioCard.js';

const VOLUME_KEY = 'mc_audio_volume';
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };

const audio = new Audio();
audio.preload = 'metadata';
const stored = Number(read(VOLUME_KEY) ?? 1);
audio.volume = stored >= 0 && stored <= 1 ? stored : 1;

const roots = new Map(); // list element -> { scopeKey, jump }
let current = null; // the track being played or paused
let queue = [];
let mini = null;
let timer = null;

const trackOf = (card) => {
  const d = card.dataset;
  return { src: d.mpSrc, name: d.mpName, title: d.mpTitle, artist: d.mpArtist, cover: d.mpCover, ms: Number(d.mpMs) || 0, msg: d.mpMsg, dl: !!d.mpDl };
};
const duration = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (current?.ms || 0) / 1000);

export function register(root, scopeKey, jump) {
  if (roots.has(root)) return;
  roots.set(root, { scopeKey, jump });
  new MutationObserver(paint).observe(root, { childList: true, subtree: true });
  paint();
}

function start(track) {
  current = track;
  audio.src = track.src;
  play();
  setMediaSession();
  if (!timer) timer = setInterval(tick, 500);
}

function play() {
  stopVoicePlayback();
  audio.play().catch(() => paint());
}

export function toggle(card, root) {
  const track = trackOf(card);
  if (current?.src === track.src) {
    if (audio.paused) play(); else audio.pause();
    return;
  }
  current = null;
  queue = [...root.querySelectorAll('.mp-card')].map(trackOf);
  start({ ...track, scopeKey: roots.get(root)?.scopeKey, jump: roots.get(root)?.jump });
}

export function stop(card) {
  if (card && card.dataset.mpSrc !== current?.src) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  current = null;
  queue = [];
  clearInterval(timer);
  timer = null;
  if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  paint();
}

export function seek(card, fraction) {
  if (card && card.dataset.mpSrc !== current?.src) return;
  if (duration()) audio.currentTime = fraction * duration();
}

export function setVolume(value) {
  audio.volume = value;
  write(VOLUME_KEY, String(value));
  paint();
}

function skip(step) {
  const to = nextIndex(queue, current?.src, step);
  if (to < 0) return false;
  start({ ...queue[to], scopeKey: current.scopeKey, jump: current.jump });
  return true;
}

function setMediaSession() {
  const ms = navigator.mediaSession;
  if (!ms || typeof MediaMetadata === 'undefined') return;
  ms.metadata = new MediaMetadata({ title: current.title, artist: current.artist, artwork: current.cover ? [{ src: current.cover, sizes: '256x256', type: 'image/jpeg' }] : [] });
  ms.setActionHandler('play', play);
  ms.setActionHandler('pause', () => audio.pause());
  ms.setActionHandler('previoustrack', () => skip(-1));
  ms.setActionHandler('nexttrack', () => skip(1));
}

function cards() {
  const found = [];
  for (const [root] of roots) {
    if (!root.isConnected) { roots.delete(root); continue; }
    found.push(...root.querySelectorAll('.mp-card'));
  }
  return found;
}

function tick() {
  cards();
  const here = [...roots.values()].some((r) => r.scopeKey === current?.scopeKey);
  if (current && !here && !keepPlaying()) stop();
  else paint();
}

function setRange(input, value) {
  if (input !== document.activeElement) input.value = value;
}

function paintCard(card) {
  const mine = current?.src === card.dataset.mpSrc;
  const playing = mine && !audio.paused;
  const button = card.querySelector('.mp-play');
  if (card.classList.contains('playing') !== playing) {
    card.classList.toggle('playing', playing);
    button.innerHTML = playing ? icons.pause(16) : icons.play(16);
    button.setAttribute('aria-label', t(playing ? 'player.pause' : 'player.play'));
  }
  const total = mine ? duration() : Number(card.dataset.mpMs) / 1000;
  setRange(card.querySelector('.mp-seek'), mine && total ? Math.round((audio.currentTime / total) * 1000) : 0);
  setRange(card.querySelector('.mp-volume'), Math.round(audio.volume * 100));
  const time = mine ? `${formatClock(audio.currentTime * 1000)} / ${formatClock(total * 1000)}` : total ? formatClock(total * 1000) : '';
  const label = card.querySelector('.mp-time');
  if (label.textContent !== time) label.textContent = time;
}

function buildMini() {
  mini = document.createElement('div');
  mini.className = 'mp-mini';
  mini.hidden = true;
  mini.innerHTML = `
    <div class="mp-cover"></div>
    <button type="button" class="mp-mini-title"><b></b><small></small></button>
    <button type="button" class="mp-btn" data-mini="prev" aria-label="${t('player.previous')}">${icons.skipBack(14)}</button>
    <button type="button" class="mp-btn mp-play" data-mini="toggle"></button>
    <button type="button" class="mp-btn" data-mini="next" aria-label="${t('player.next')}">${icons.skipForward(14)}</button>
    <button type="button" class="mp-btn" data-mini="close" aria-label="${t('player.close')}">${icons.x(14)}</button>
    <input type="range" class="mp-seek" min="0" max="1000" value="0" aria-label="${t('player.seek')}">`;
  mini.addEventListener('click', (e) => {
    const act = e.target.closest('[data-mini]')?.dataset.mini;
    if (act === 'prev') skip(-1);
    else if (act === 'next') skip(1);
    else if (act === 'close') stop();
    else if (act === 'toggle') { if (audio.paused) play(); else audio.pause(); }
    else if (e.target.closest('.mp-mini-title')) current?.jump?.(Number(current.msg));
  });
  mini.querySelector('.mp-seek').addEventListener('input', (e) => seek(null, Number(e.target.value) / 1000));
  document.body.appendChild(mini);
}

function paintMini(onScreen) {
  if (!mini && !current) return;
  if (!mini) buildMini();
  mini.hidden = !current || onScreen;
  if (mini.hidden) return;
  if (mini.dataset.src !== current.src) {
    mini.dataset.src = current.src;
    mini.querySelector('.mp-cover').innerHTML = current.cover ? `<img src="${escapeHtml(current.cover)}" alt="">` : icons.music(20);
    mini.querySelector('b').textContent = current.title;
    mini.querySelector('small').textContent = current.artist;
  }
  const button = mini.querySelector('[data-mini="toggle"]');
  const state = audio.paused ? 'paused' : 'playing';
  if (button.dataset.state !== state) {
    button.dataset.state = state;
    button.innerHTML = audio.paused ? icons.play(16) : icons.pause(16);
    button.setAttribute('aria-label', t(audio.paused ? 'player.play' : 'player.pause'));
  }
  mini.querySelector('[data-mini="prev"]').disabled = nextIndex(queue, current.src, -1) < 0;
  mini.querySelector('[data-mini="next"]').disabled = nextIndex(queue, current.src, 1) < 0;
  setRange(mini.querySelector('.mp-seek'), duration() ? Math.round((audio.currentTime / duration()) * 1000) : 0);
}

function paint() {
  let onScreen = false;
  for (const card of cards()) {
    paintCard(card);
    if (current && card.dataset.mpSrc === current.src && card.getClientRects().length) onScreen = true;
  }
  paintMini(onScreen);
}

for (const event of ['play', 'pause', 'timeupdate', 'durationchange']) audio.addEventListener(event, paint);
audio.addEventListener('ended', () => { if (!skip(1)) stop(); });
audio.addEventListener('error', () => {
  if (!current) return;
  // A format this device cannot play: offer the file instead, where downloading is allowed.
  for (const card of cards()) {
    if (card.dataset.mpSrc !== current.src) continue;
    const row = card.querySelector('.mp-row');
    row.innerHTML = current.dl ? `<a href="${escapeHtml(current.src)}" download="${escapeHtml(current.name)}">${escapeHtml(t('player.unsupported'))}</a>` : escapeHtml(t('player.unsupported'));
    card.classList.add('broken');
  }
  stop();
});
onVoicePlay(() => audio.pause());
bus.on('ws:message_delete', ({ messageId }) => {
  if (current && String(messageId) === current.msg) stop();
});
