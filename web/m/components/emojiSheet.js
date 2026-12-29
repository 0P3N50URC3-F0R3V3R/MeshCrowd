import { openSheet } from './bottomSheet.js';
import { api } from '../../js/api.js';
import { escapeHtml } from '../../js/utils.js';
import { t } from '../../js/i18n.js';
import { EMOJI_CATEGORIES } from '../../js/emoji-data.js';
import { isEmojiSupported } from '../../js/emojiSupport.js';
import { playSoundboardAudio } from '../../js/soundboardPrefs.js';

export const QUICK_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

// Loaded on the first search: the name list must not slow down the app's start.
let searchEmoji = null;

const RECENT_KEY = 'mc.recentEmoji';
function recentEmoji() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } }
function pushRecent(e) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...recentEmoji().filter((x) => x !== e)].slice(0, 24))); } catch { /* storage unavailable */ }
}

// Resolves to a unicode character, or ":name:" for a server custom emoji.
// With `onPick` the sheet stays open after each tap (so several can be added) and resolves null when dismissed.
export function openEmojiSheet(customEmoji = [], onPick = null, customLabel = t('emojiPicker.thisServer')) {
  return new Promise((resolve) => {
    let chosen = null;
    // A recent custom emoji is stored as ":name:": draw its image, and leave it out where it does not exist.
    const recent = recentEmoji().map((v) => {
      const m = /^:(.+):$/.exec(v);
      return m ? customEmoji.find((c) => c.name === m[1]) : v;
    }).filter(Boolean);
    const cats = [
      customEmoji.length && { id: 'custom', icon: '⭐', label: customLabel, custom: customEmoji },
      recent.length && { id: 'recent', icon: '🕘', label: t('m.emojiRecent'), emoji: recent },
      ...EMOJI_CATEGORIES.filter((c) => c.id !== 'all').map((c) => ({ ...c, emoji: c.emoji.filter(isEmojiSupported) })).filter((c) => c.emoji.length),
    ].filter(Boolean);
    const cell = (e) => (e.image_path
      ? `<button class="m-emoji-btn" data-e=":${escapeHtml(e.name)}:" title=":${escapeHtml(e.name)}:"><img class="custom-emoji" loading="lazy" decoding="async" src="${escapeHtml(e.image_path)}" alt=":${escapeHtml(e.name)}:"></button>`
      : `<button class="m-emoji-btn" data-e="${escapeHtml(e)}">${e}</button>`);
    openSheet({
      html: `<input class="m-input" id="e-search" placeholder="${escapeHtml(t('m.emojiSearch'))}" autocomplete="off">
        <div class="m-emoji-tabs" id="e-tabs">${cats.map((c) => `<button data-cat="${c.id}" title="${escapeHtml(c.label)}">${c.icon}</button>`).join('')}</div>
        <div class="m-emoji-scroll" id="e-list"></div>`,
      onMount: (body, close) => {
        const list = body.querySelector('#e-list');
        const paint = (q) => {
          q = q.trim().toLowerCase();
          if (q && !searchEmoji) {
            import('../../js/emojiSearch.js').then((m) => { searchEmoji = m.searchEmoji; paint(body.querySelector('#e-search').value); });
            return;
          }
          if (q) {
            const custom = customEmoji.filter((e) => e.name.toLowerCase().includes(q));
            const named = searchEmoji(q).filter(isEmojiSupported);
            list.innerHTML = custom.length || named.length
              ? `<div class="m-emoji-grid">${custom.map(cell).join('')}${named.map(cell).join('')}</div>`
              : `<div class="m-empty">${t('m.emojiNone')}</div>`;
            return;
          }
          list.innerHTML = cats.map((c) => `<div class="m-emoji-label" id="cat-${c.id}">${escapeHtml(c.label)}</div>
            <div class="m-emoji-grid">${(c.custom || c.emoji).map(cell).join('')}</div>`).join('');
        };
        paint('');
        body.querySelector('#e-search').addEventListener('input', (ev) => paint(ev.target.value));
        body.querySelector('#e-tabs').addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-cat]');
          if (b) { body.querySelector('#e-search').value = ''; paint(''); list.querySelector(`#cat-${b.dataset.cat}`)?.scrollIntoView({ block: 'start' }); }
        });
        body.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-e]');
          if (!b) return;
          pushRecent(b.dataset.e);
          if (onPick) { onPick(b.dataset.e); return; }
          chosen = b.dataset.e;
          close();
        });
      },
      onClose: () => resolve(chosen),
    });
  });
}

export function openStickerSheet(ctx) {
  return new Promise((resolve) => {
    let chosen = null;
    let stickers = ctx.detail?.stickers || [];
    const loadDm = ctx.kind === 'dm' ? api.listAvailableStickers().then((r) => { stickers = r.stickers; }).catch(() => {}) : Promise.resolve();
    openSheet({
      title: t('m.stickers'),
      html: `<input class="m-input" id="s-search" placeholder="${escapeHtml(t('stickerPicker.searchPlaceholder'))}" autocomplete="off"><div id="s-grid"></div>`,
      onMount: (body, close) => {
        const grid = body.querySelector('#s-grid');
        const paint = (q) => {
          q = q.trim().toLowerCase();
          const shown = q ? stickers.filter((s) => s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q)) : stickers;
          grid.innerHTML = shown.length
            ? `<div class="m-sticker-grid">${shown.map((s) => `<button class="m-sticker-btn" data-s="${s.id}"><img class="anim-hover" loading="lazy" decoding="async" src="${escapeHtml(s.image_path)}" alt="${escapeHtml(s.name)}"><small>${escapeHtml(s.name)}${s.serverName ? ` · ${escapeHtml(s.serverName)}` : ''}</small></button>`).join('')}</div>`
            : `<div class="m-empty">${t('stickerPicker.noMatching')}</div>`;
        };
        paint('');
        loadDm.then(() => paint(body.querySelector('#s-search').value));
        body.querySelector('#s-search').addEventListener('input', (ev) => paint(ev.target.value));
        body.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-s]');
          if (b) { chosen = stickers.find((s) => s.id === Number(b.dataset.s)) || null; close(); }
        });
      },
      onClose: () => resolve(chosen),
    });
  });
}

export function openSoundSheet(ctx) {
  return new Promise((resolve) => {
    let chosen = null;
    let sounds = ctx.detail?.sounds || [];
    const loadDm = ctx.kind === 'dm' ? api.listAvailableSounds().then((r) => { sounds = r.sounds; }).catch(() => {}) : Promise.resolve();
    openSheet({
      title: t('admin.soundboardTab'),
      html: `<input class="m-input" id="sb-search" placeholder="${escapeHtml(t('soundboardPicker.searchPlaceholder'))}" autocomplete="off"><div id="sb-list"></div>`,
      onMount: (body, close) => {
        const list = body.querySelector('#sb-list');
        const paint = (q) => {
          q = q.trim().toLowerCase();
          const shown = q ? sounds.filter((s) => s.name.toLowerCase().includes(q)) : sounds;
          list.innerHTML = shown.length
            ? shown.map((s) => `<div class="m-row m-sound-row"><button class="m-grow m-sound-pick" data-send="${s.id}"><span class="m-sound-emoji">${escapeHtml(s.emoji) || '🔊'}</span><b>${escapeHtml(s.name)}</b></button><button class="m-icon-btn" data-play="${s.id}" aria-label="▶">▶</button></div>`).join('')
            : `<div class="m-empty">${t(sounds.length ? 'soundboardPicker.noMatching' : 'soundboardPicker.noneUploaded')}</div>`;
        };
        paint('');
        loadDm.then(() => paint(body.querySelector('#sb-search').value));
        body.querySelector('#sb-search').addEventListener('input', (ev) => paint(ev.target.value));
        body.addEventListener('click', (ev) => {
          const play = ev.target.closest('[data-play]');
          if (play) { const s = sounds.find((x) => x.id === Number(play.dataset.play)); if (s) playSoundboardAudio(s.audioPath); return; }
          const send = ev.target.closest('[data-send]');
          if (send) { chosen = sounds.find((s) => s.id === Number(send.dataset.send)) || null; close(); }
        });
      },
      onClose: () => resolve(chosen),
    });
  });
}
