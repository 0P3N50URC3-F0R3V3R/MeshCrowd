import { escapeHtml } from './utils.js';
import { t } from './i18n.js';
import { icons } from './icons.js';
import { formatClock } from './voiceMessage.js';

const PLAYER_MIME = /^audio\/(mpeg|mp3|ogg|wav|x-wav|wave|vnd\.wave|flac|x-flac)$/i;

export const isPlayerAudio = (att) => !att.voiceMs && !!att.url && PLAYER_MIME.test(att.mimeType || '');

export function nextIndex(queue, src, step) {
  const at = queue.findIndex((q) => q.src === src);
  const to = at + step;
  return at >= 0 && to >= 0 && to < queue.length ? to : -1;
}

const KEEP_KEY = 'mc_audio_keep';
export function keepPlaying() {
  try { return localStorage.getItem(KEEP_KEY) !== 'off'; } catch { return true; }
}
export function setKeepPlaying(on) {
  try { localStorage.setItem(KEEP_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
}

// The player is only fetched once a song is on screen, so a start without music costs nothing.
let player = null;
export function loadPlayer() {
  if (!player && typeof document !== 'undefined') player = import('./audioPlayer.js');
  return player;
}

export function audioCardHtml(att, { messageId, canDownload = true } = {}) {
  loadPlayer();
  const audio = att.audio || {};
  const title = audio.title || att.fileName;
  const data = {
    src: att.url, name: att.fileName, title, artist: audio.artist || '', cover: audio.coverUrl || '',
    ms: audio.durationMs || 0, msg: messageId, dl: canDownload ? '1' : '',
  };
  const attrs = Object.entries(data).map(([k, v]) => `data-mp-${k}="${escapeHtml(String(v))}"`).join(' ');
  const cover = audio.coverUrl ? `<img src="${escapeHtml(audio.coverUrl)}" alt="" loading="lazy">` : icons.music(32);
  return `<div class="mp-card" ${attrs}>
    <div class="mp-cover">${cover}</div>
    <div class="mp-body">
      <div class="mp-title" title="${escapeHtml(att.fileName)}">${escapeHtml(title)}</div>
      <div class="mp-artist">${escapeHtml(audio.artist || '')}</div>
      <div class="mp-row">
        <button type="button" class="mp-btn mp-play" data-mp-act="toggle" aria-label="${t('player.play')}">${icons.play(16)}</button>
        <button type="button" class="mp-btn" data-mp-act="stop" aria-label="${t('player.stop')}">${icons.stop(14)}</button>
        <input type="range" class="mp-seek" min="0" max="1000" value="0" aria-label="${t('player.seek')}">
        <span class="mp-time">${audio.durationMs ? formatClock(audio.durationMs) : ''}</span>
      </div>
      <div class="mp-row mp-volume-row">
        <span>${icons.volume(14)}</span>
        <input type="range" class="mp-volume" min="0" max="100" value="100" aria-label="${t('player.volume')}">
      </div>
    </div>
  </div>`;
}

// `jump(messageId)` opens this list again at that message, for the mini player's title.
export function wireAudioPlayers(root, scopeKey, jump) {
  const run = (fn) => loadPlayer()?.then((p) => fn(p)).catch((err) => console.error('[player]', err));
  const register = (p) => p.register(root, scopeKey, jump);
  const observer = new MutationObserver(() => {
    if (!root.querySelector('.mp-card')) return;
    observer.disconnect();
    run(register);
  });
  observer.observe(root, { childList: true, subtree: true });
  root.addEventListener('click', (e) => {
    const card = e.target.closest('.mp-card');
    const act = e.target.closest('[data-mp-act]')?.dataset.mpAct;
    if (card && act) run((p) => { register(p); p[act](card, root); });
  });
  root.addEventListener('input', (e) => {
    const card = e.target.closest('.mp-card');
    if (!card) return;
    const value = Number(e.target.value);
    if (e.target.matches('.mp-seek')) run((p) => p.seek(card, value / 1000));
    else if (e.target.matches('.mp-volume')) run((p) => p.setVolume(value / 100));
  });
}
