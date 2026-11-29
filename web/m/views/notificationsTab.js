import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml, formatShortTime } from '../../js/utils.js';
import { state, clearActivity } from '../../js/state.js';
import { nav } from '../router.js';
import { shownFlags } from '../../js/protection.mjs';
import { protect, unprotect, isHiddenOutside, liveEntry } from '../../js/protectionDom.js';

const ICON = { mention: 'atSign', dm: 'messageSquare', channel: 'hash', pin: 'pin', thread: 'messageSquare' };

export function mountNotificationsTab(host) {
  host.innerHTML = `<div class="m-page-title" style="display:flex;align-items:center;justify-content:space-between"><span>${t('m.notificationsTitle')}</span><button class="m-icon-btn" id="m-clear-notifs" aria-label="${t('m.notificationsClear')}" title="${t('m.notificationsClear')}">${icons.trash(20)}</button></div><div class="m-scroll" id="m-feed"></div>`;
  const feed = host.querySelector('#m-feed');
  let visible = true;
  function paint() {
    if (visible) protect('m:activity', feed, shownFlags(state.activityFeed.map(liveEntry), isHiddenOutside));
    host.querySelector('#m-clear-notifs').hidden = !state.activityFeed.length;
    feed.innerHTML = state.activityFeed.length ? state.activityFeed.map((a) => `
      <button class="m-row m-notif" data-id="${a.id}"><span class="m-sheet-icon">${icons[ICON[a.kind] || 'bell'](20)}</span>
        <span class="m-grow"><b>${escapeHtml(a.title)}</b><small>${escapeHtml(isHiddenOutside(liveEntry(a)) ? t('protection.placeholder') : a.body || '')}</small></span><small>${formatShortTime(a.createdAt)}</small></button>`).join('')
      : `<div class="m-empty">${t('m.notificationsEmpty')}</div>`;
  }
  host.querySelector('#m-clear-notifs').addEventListener('click', clearActivity);
  feed.addEventListener('click', (e) => {
    const a = state.activityFeed.find((x) => x.id === e.target.closest('[data-id]')?.dataset.id);
    if (!a) return;
    if (a.scopeType === 'dm') nav.push('chat', { kind: 'dm', dmId: a.scopeId });
    else if (a.threadId) nav.push('chat', { kind: 'thread', serverId: a.serverId, channelId: a.scopeId, threadId: a.threadId, jumpToMessageId: a.messageId });
    else if (a.scopeType === 'channel') nav.push('chat', { kind: 'channel', serverId: a.serverId, channelId: a.scopeId, jumpToMessageId: a.messageId });
  });
  const offs = [bus.on('state:activity', paint), bus.on('state:serverDetail', paint)];
  const off = () => offs.forEach((stop) => stop());
  paint();
  return {
    destroy() { off(); unprotect('m:activity'); },
    onShow() { visible = true; paint(); },
    onHide() { visible = false; unprotect('m:activity'); },
  };
}
