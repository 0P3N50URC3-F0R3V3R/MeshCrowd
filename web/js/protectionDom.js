// The browser side of channel protection. Views only use the exports of this file.
import { PROTECT, clientEnv, gateFor, createRegistry, hiddenOutside, holdClass, withLiveFlags } from './protection.mjs';
import { state, getServerDetail } from './state.js';
import { escapeHtml } from './utils.js';
import { icons } from './icons.js';
import { t } from './i18n.js';

const WATERMARK_REFRESH_MS = 60_000;

const inField = (node) => {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  return !!el?.closest('input, textarea, [contenteditable="true"]');
};

function listen(el, type, handler, undo) {
  el.addEventListener(type, handler, true);
  undo.push(() => el.removeEventListener(type, handler, true));
}

function watermarkTile() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const text = escapeHtml(`${state.me?.username || ''} · ${stamp}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="170"><text x="160" y="85" text-anchor="middle" transform="rotate(-24 160 85)" font-family="sans-serif" font-size="14" fill="#808080" fill-opacity="0.3">${text}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function onApply(el, flags) {
  const undo = [];
  if (flags & PROTECT.copy) {
    undo.push(holdClass(el, 'is-nocopy'));
    const block = (e) => { if (!inField(e.target)) e.preventDefault(); };
    for (const type of ['copy', 'cut', 'dragstart']) listen(el, type, block, undo);
    listen(el, 'contextmenu', (e) => { if (!inField(e.target) && String(window.getSelection())) e.preventDefault(); }, undo);
  }
  if (flags & PROTECT.download) {
    listen(el, 'contextmenu', (e) => { if (e.target.closest?.('img, video, audio')) e.preventDefault(); }, undo);
    listen(el, 'dragstart', (e) => { if (e.target.closest?.('img, video, audio')) e.preventDefault(); }, undo);
  }
  if (flags & PROTECT.watermark) {
    const mark = document.createElement('div');
    mark.className = 'protect-watermark';
    mark.setAttribute('aria-hidden', 'true');
    // An overlay inside a scrolling element moves with its content, so it has to be as tall as all
    // of it. Measured from zero height, or the overlay itself would keep the element scrollable.
    const fit = () => {
      if (mark.parentNode !== el) el.appendChild(mark);
      mark.style.height = '0px';
      mark.style.height = `${Math.max(el.scrollHeight, el.clientHeight)}px`;
    };
    const paint = () => { mark.style.backgroundImage = watermarkTile(); fit(); };
    undo.push(holdClass(el, 'is-watermarked'));
    paint();
    // Views rewrite their own innerHTML, which would take the overlay with it. Style changes are not
    // observed, so fit() cannot retrigger this.
    const observer = new MutationObserver(fit);
    observer.observe(el, { childList: true, subtree: true });
    const resizer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    resizer?.observe(el);
    el.addEventListener('load', fit, true);
    const timer = setInterval(paint, WATERMARK_REFRESH_MS);
    undo.push(() => { observer.disconnect(); resizer?.disconnect(); el.removeEventListener('load', fit, true); clearInterval(timer); mark.remove(); });
  }
  return () => { for (const fn of undo) fn(); };
}

const registry = createRegistry({
  capture: (on) => clientEnv(window).capture?.(on),
  onApply,
});

export const protect = (slot, el, flags) => registry.set(slot, el, flags || 0);
export const unprotect = (slot) => registry.clear(slot);
export const unprotectPrefix = (prefix) => registry.clearPrefix(prefix);
export const gateOf = (flags) => gateFor(flags || 0, clientEnv(window));

export const isHiddenOutside = (item) => hiddenOutside(item, clientEnv(window));

export function channelFlags(serverId, channelId) {
  return getServerDetail(serverId)?.channels.find((c) => c.id === channelId)?.protect_flags || 0;
}

export const liveEntry = (item) => withLiveFlags(item, channelFlags);

export function gateHtml(reason) {
  const key = reason === 'update' ? 'gateUpdate' : 'gateBrowser';
  return `<div class="empty-state protect-gate"><div class="intro-icon">${icons.shield(48)}</div><h3>${t(`protection.${key}Title`)}</h3><p>${t(`protection.${key}Body`)}</p></div>`;
}
