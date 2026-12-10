import { api } from '../../js/api.js';
import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml, avatarHtml, formatBytes } from '../../js/utils.js';
import { state, pinUnseen, nameFor, notificationPrefFor, setNotificationPref as setPrefState } from '../../js/state.js';
import { nav } from '../router.js';
import { ensureServerDetail } from '../data.js';
import { markPinsSeen } from '../../js/pinSeen.js';
import { handleError } from '../lib/errors.js';
import { pickChannelLevel } from '../lib/notifLevel.js';
import { dmTitle } from '../lib/dmPreview.mjs';
import { collectItems } from '../lib/infoItems.mjs';
import { openImageViewer } from '../components/bottomSheet.js';
import { canDownload } from '../../js/protection.mjs';
import { channelFlags } from '../../js/protectionDom.js';
import { openProfileSheet } from './profileSheet.js';
import { userActionItems } from '../../js/views/userMenu.js';
import { openReportModal } from '../../js/views/profile.js';
import { onLongPress } from '../lib/longPress.js';
import { presentMenu } from '../lib/menuSheet.js';

const TABS = [['members', 'm.infoMembers'], ['media', 'm.infoMedia'], ['links', 'm.infoLinks'], ['files', 'm.infoFiles'], ['pins', 'm.infoPins']];

export function mountInfo(el, params) {
  const kind = params.kind;
  const scopeType = kind;
  const scopeId = kind === 'dm' ? params.dmId : kind === 'thread' ? params.threadId : params.channelId;
  let tab = 'members';
  let items = null;
  let pins = null;
  let members = [];
  const protectFlags = () => (kind === 'dm' ? 0 : channelFlags(params.serverId, params.channelId));
  const dm = kind === 'dm' ? state.dms.find((d) => d.id === params.dmId) : null;

  el.innerHTML = `<div class="m-header"><button class="m-icon-btn" id="m-back">${icons.arrowLeft(22)}</button><h1 id="m-title"></h1></div>
    <div class="m-info-actions" id="m-qa"></div><div class="m-tabs" id="m-tabs"></div><div class="m-scroll" id="m-pane"></div>`;
  el.querySelector('#m-back').addEventListener('click', () => nav.back());
  const pane = el.querySelector('#m-pane');

  function paintTabs() {
    el.querySelector('#m-tabs').innerHTML = TABS.map(([id, key]) => `<button class="m-tabchip${id === tab ? ' active' : ''}${id === 'pins' && pinUnseen(scopeType, scopeId) ? ' m-pin-dot' : ''}" data-t="${id}">${t(key)}</button>`).join('');
  }
  function paintQuick() {
    const prefScope = kind === 'dm' ? 'dm' : 'channel';
    const muted = notificationPrefFor(prefScope, kind === 'dm' ? params.dmId : params.channelId) === 'mute';
    el.querySelector('#m-qa').innerHTML = `
      <button class="m-qa" data-q="search">${icons.search(22)}<span>${t('m.searchAction')}</span></button>
      <button class="m-qa${pinUnseen(scopeType, scopeId) ? ' m-pin-dot' : ''}" data-q="pins">${icons.pin(22)}<span>${t('m.infoPins')}</span></button>
      ${kind === 'thread' ? '' : `<button class="m-qa" data-q="mute">${icons.bell(22)}<span>${kind === 'dm' ? (muted ? t('m.unmute') : t('m.mute')) : t('m.notifLevel')}</span></button>`}`;
  }

  async function loadItems() {
    if (items) return;
    let all = [];
    let before;
    for (let i = 0; i < 4; i += 1) {
      const q = { limit: 50, before };
      const res = kind === 'dm' ? await api.listDmMessages(params.dmId, q)
        : kind === 'thread' ? await api.listThreadMessages(params.serverId, params.channelId, params.threadId, q)
          : await api.listChannelMessages(params.serverId, params.channelId, q);
      if (!res.messages.length) break;
      all = all.concat(res.messages);
      before = Math.min(...res.messages.map((m) => m.id));
      if (res.messages.length < 50) break;
    }
    items = collectItems(all);
  }

  async function paintPane() {
    paintTabs();
    const none = `<div class="m-empty">${t('m.infoNone')}</div>`;
    try {
      if (tab === 'members') {
        pane.innerHTML = members.map((u) => `<button class="m-row" data-u="${u.id}">${avatarHtml(u, 40)}<span class="m-grow"><b>${escapeHtml(nameFor(u))}</b><small>@${escapeHtml(u.username)}</small></span></button>`).join('') || none;
      } else if (tab === 'pins') {
        markPinsSeen(scopeType, scopeId);
        if (!pins) {
          pins = (await api.listPins(scopeType, scopeId)).messages;
        }
        pane.innerHTML = pins.map((m) => `<button class="m-row" data-pin="${m.id}"><span class="m-grow"><b>${escapeHtml(m.author.displayName)}</b><small>${escapeHtml(m.content || '')}</small></span></button>`).join('') || none;
      } else {
        await loadItems();
        if (tab === 'media') {
          pane.innerHTML = items.media.length ? `<div class="m-media-grid">${items.media.map((m) => (m.mimeType.startsWith('image/')
            ? `<button class="m-media-cell" data-v="${escapeHtml(m.url)}"><img src="${escapeHtml(m.url)}" alt="" loading="lazy"></button>`
            : !canDownload(protectFlags(), true) ? `<div class="m-media-cell">${icons.file(24)}</div>`
              : `<a class="m-media-cell" href="${escapeHtml(m.url)}" target="_blank" rel="noopener">${icons.file(24)}</a>`)).join('')}</div>` : none;
        } else if (tab === 'files') {
          pane.innerHTML = items.files.map((f) => {
            const inner = `${icons.file(20)}<span class="m-grow"><b>${escapeHtml(f.fileName)}</b><small>${formatBytes(f.sizeBytes)}</small></span>`;
            return canDownload(protectFlags(), (f.mimeType || '').startsWith('audio/'))
              ? `<a class="m-row" href="${escapeHtml(f.url)}" download="${escapeHtml(f.fileName)}">${inner}</a>`
              : `<div class="m-row" title="${escapeHtml(t('protection.downloadBlocked'))}">${inner}</div>`;
          }).join('') || none;
        } else if (tab === 'links') {
          pane.innerHTML = items.links.map((u) => `<a class="m-row" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${icons.link(18)}<span class="m-grow"><b>${escapeHtml(u)}</b></span></a>`).join('') || none;
        }
      }
    } catch (err) { handleError(err, 'm.loadFailed'); }
  }

  el.addEventListener('click', async (e) => {
    const tb = e.target.closest('[data-t]');
    if (tb) { tab = tb.dataset.t; paintPane(); return; }
    const u = e.target.closest('[data-u]');
    if (u) return openProfileSheet(Number(u.dataset.u), { serverId: params.serverId });
    const pin = e.target.closest('[data-pin]');
    if (pin) return nav.push('chat', { kind, serverId: params.serverId, channelId: params.channelId, dmId: params.dmId, threadId: params.threadId, jumpToMessageId: Number(pin.dataset.pin) });
    const v = e.target.closest('[data-v]');
    if (v) return openImageViewer(v.dataset.v, '', protectFlags());
    const q = e.target.closest('[data-q]')?.dataset.q;
    if (q === 'search') nav.push('search', { serverId: params.serverId, channelId: params.channelId, dmId: params.dmId });
    else if (q === 'pins') { tab = 'pins'; paintPane(); }
    else if (q === 'mute' && kind !== 'dm') {
      await pickChannelLevel(params.channelId, el.querySelector('#m-title').textContent);
      paintQuick();
    } else if (q === 'mute') {
      const pref = notificationPrefFor('dm', params.dmId) === 'mute' ? 'all' : 'mute';
      try { await api.setNotificationPref('dm', params.dmId, pref); setPrefState('dm', params.dmId, pref); paintQuick(); } catch (err) { handleError(err); }
    }
  });

  onLongPress(pane, '[data-u]', (node) => {
    const u = members.find((x) => x.id === Number(node.dataset.u));
    if (u && u.id !== state.me.id) presentMenu(userActionItems(u, { openProfile: (id) => openProfileSheet(id, { serverId: params.serverId }), withMessage: true, onReport: openReportModal }), nameFor(u));
  });

  const offUpdate = bus.on('ws:message_update', ({ message }) => {
    if (!message || message.scopeType !== scopeType || message.scopeId !== scopeId) return;
    pins = null;
    if (tab === 'pins') paintPane();
  });

  (async () => {
    let title;
    if (kind === 'dm') { title = dmTitle(dm, nameFor); members = [state.me, ...dm.members]; }
    else {
      const detail = await ensureServerDetail(params.serverId);
      const channel = detail.channels.find((c) => c.id === params.channelId);
      title = kind === 'thread' ? t('m.threads') : `# ${channel.name}`;
      members = detail.members.map((m) => m.user);
    }
    el.querySelector('#m-title').textContent = title;
    paintQuick();
    paintPane();
  })().catch((err) => handleError(err, 'm.loadFailed'));
  return { destroy: offUpdate };
}
