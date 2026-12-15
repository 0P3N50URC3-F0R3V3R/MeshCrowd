import { icons } from '../icons.js';
import { avatarHtml, escapeHtml } from '../utils.js';
import { t } from '../i18n.js';
import { nextZIndex } from '../zstack.js';
import { MAP_RADIUS, clampToMap } from '../spatialLayout.mjs';

// The spatial audio map: you in the middle, everyone else where you drag them. Positions are owned by the caller
// (session only); this only draws them and reports drags and layout buttons.
export function openSpatialMap({ participants, positions, pinned, speaking, onChange, onLayout, onClose }) {
  const overlay = document.createElement('div');
  overlay.className = 'spatial-overlay';
  overlay.style.zIndex = nextZIndex();
  overlay.innerHTML = `
    <div class="spatial-pop" role="dialog" aria-label="${escapeHtml(t('voice.spatialMapTitle'))}">
      <div class="spatial-head">
        <span class="spatial-head-icon">${icons.map(20)}</span>
        <div class="spatial-head-text"><div class="spatial-title">${t('voice.spatialMapTitle')}</div><div class="spatial-sub" id="sp-count"></div></div>
        <button class="btn-icon" id="sp-close" title="${escapeHtml(t('common.close'))}">${icons.x(18)}</button>
      </div>
      <div class="spatial-stage"><div class="spatial-map" id="sp-map">
        <div class="spatial-ring"></div>
        <div class="spatial-you">${t('voice.spatialYou')}</div>
      </div></div>
      <div class="spatial-foot">
        <select class="input" id="sp-layout" aria-label="${escapeHtml(t('voice.spatialLayoutLabel'))}">
          <option value="">${t('voice.spatialLayoutLabel')}</option>
          <option value="circle">${t('voice.spatialLayoutCircle')}</option>
          <option value="grid">${t('voice.spatialLayoutGrid')}</option>
        </select>
        <span class="spatial-foot-spacer"></span>
        <button class="btn btn-secondary" id="sp-reset">${icons.refresh(16)} ${t('voice.spatialReset')}</button>
        <button class="btn btn-secondary" id="sp-random">${icons.shuffle(16)} ${t('voice.spatialRandomize')}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const map = overlay.querySelector('#sp-map');
  const nodes = new Map();
  let dragging = null;

  const place = (el, p) => {
    el.style.left = `${50 + (p.x / MAP_RADIUS) * 50}%`;
    el.style.top = `${50 + (p.y / MAP_RADIUS) * 50}%`;
  };

  function refresh() {
    const list = participants();
    overlay.querySelector('#sp-count').textContent = t(list.length === 1 ? 'voice.spatialMapParticipantOne' : 'voice.spatialMapParticipants', { count: list.length });
    const ids = new Set(list.map((u) => u.id));
    for (const [id, el] of nodes) if (!ids.has(id)) { el.remove(); nodes.delete(id); }
    const pos = positions();
    const pins = pinned();
    for (const u of list) {
      let el = nodes.get(u.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'spatial-person';
        el.dataset.uid = u.id;
        el.innerHTML = `<div class="spatial-avatar">${avatarHtml(u, 44)}</div><div class="spatial-name">${escapeHtml(u.displayName)}</div>`;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          el.setPointerCapture(e.pointerId);
          dragging = u.id;
          el.classList.add('dragging');
        });
        el.addEventListener('pointermove', (e) => {
          if (dragging !== u.id) return;
          const r = map.getBoundingClientRect();
          const p = clampToMap({ x: ((e.clientX - r.left) / r.width * 2 - 1) * MAP_RADIUS, y: ((e.clientY - r.top) / r.height * 2 - 1) * MAP_RADIUS });
          place(el, p);
          el.classList.add('pinned');
          onChange(u.id, p);
        });
        const end = () => { if (dragging === u.id) { dragging = null; el.classList.remove('dragging'); } };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        map.appendChild(el);
        nodes.set(u.id, el);
      }
      if (dragging !== u.id && pos.has(u.id)) place(el, pos.get(u.id));
      el.classList.toggle('pinned', pins.has(u.id));
    }
  }

  const tick = setInterval(() => {
    for (const [id, el] of nodes) el.classList.toggle('speaking', !!speaking(id));
  }, 250);

  function close() {
    clearInterval(tick);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    onClose?.();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#sp-close').addEventListener('click', close);
  overlay.querySelector('#sp-reset').addEventListener('click', () => onLayout('reset'));
  overlay.querySelector('#sp-random').addEventListener('click', () => onLayout('random'));
  overlay.querySelector('#sp-layout').addEventListener('change', (e) => {
    const v = e.target.value;
    e.target.value = '';
    if (v) onLayout(v);
  });
  refresh();
  return { refresh, close };
}
