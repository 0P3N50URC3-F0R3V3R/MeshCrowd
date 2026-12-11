import { api } from '../../js/api.js';
import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml, avatarHtml, statusEmojiBadge, formatShortTime, toast } from '../../js/utils.js';
import { notesName, notesIconHtml } from '../../js/notesLabel.js';
import {
  state, isUnread, nameFor, dmPrefFor, presenceFor,
} from '../../js/state.js';
import { nav } from '../router.js';
import { handleError } from '../lib/errors.js';
import { onLongPress } from '../lib/longPress.js';
import { dmPreview, dmTitle } from '../lib/dmPreview.mjs';
import { promptSheet } from '../components/bottomSheet.js';
import { openDmContextMenu } from '../../js/views/sidebar.js';

export function mountMessagesTab(host) {
  let filter = '';
  host.innerHTML = `
    <div class="m-page-head">
      <div class="m-page-title">${t('m.messagesTitle')}</div>
      <button class="m-icon-btn" id="m-friends" style="position:relative" aria-label="${t('m.friends')}">${icons.users(22)}<i class="m-badge hidden" id="m-friends-badge"></i></button>
      <button class="btn btn-secondary m-pill" id="m-addfriend">${icons.plus(14)} ${t('m.addFriend')}</button>
    </div>
    <div class="m-searchbar"><input class="m-input" id="m-filter" type="search" enterkeyhint="search" placeholder="${t('m.searchConversations')}"></div>
    ${state.config.notesEnabled !== false ? `<button class="m-row m-chan" id="m-dm-notes"><span class="m-chan-icon" data-notes-icon="20">${notesIconHtml(20)}</span><span class="m-grow"><b data-notes-label>${escapeHtml(notesName())}</b></span></button>` : ''}
    <div class="m-scroll" id="m-dm-list"></div>
    <button class="m-fab" id="m-new">${icons.messageSquare(18)} ${t('m.newMessage')}</button>`;
  const list = host.querySelector('#m-dm-list');

  const sorted = () => state.dms
    .filter((d) => !dmPrefFor(d.id).hidden)
    .filter((d) => !filter || dmTitle(d, nameFor).toLowerCase().includes(filter))
    .sort((a, b) => (Number(dmPrefFor(b.id).pinned) - Number(dmPrefFor(a.id).pinned)) || (Number(!!dmPrefFor(b.id).favorite) - Number(!!dmPrefFor(a.id).favorite)) || ((b.lastMessage?.id || 0) - (a.lastMessage?.id || 0)));

  function paint() {
    const dms = sorted();
    list.innerHTML = dms.length ? dms.map((d) => {
      const unread = isUnread('dm', d.id, d.lastMessage?.id);
      const who = d.members[0];
      const status = d.isGroup ? '' : `<i class="m-status s-${escapeHtml(presenceFor(who)?.status || 'offline')}"></i>${statusEmojiBadge(presenceFor(who))}`;
      return `<button class="m-row m-dm${unread ? ' unread' : ''}" data-dm="${d.id}">
        <span class="m-dm-avatar">${avatarHtml(d.isGroup ? { id: d.id, displayName: dmTitle(d, nameFor) } : who, 44)}${status}</span>
        <span class="m-grow"><b>${escapeHtml(dmTitle(d, nameFor))}${dmPrefFor(d.id).pinned ? ` ${icons.pin(12)}` : ''}${dmPrefFor(d.id).favorite ? ` ${icons.star(12)}` : ''}</b>
          <small>${escapeHtml(dmPreview(d, { attachmentLabel: t('m.dmPreviewAttachment'), stickerLabel: t('m.dmPreviewSticker') }))}</small></span>
        <span class="m-dm-meta">${d.lastMessage ? `<small>${formatShortTime(d.lastMessage.createdAt)}</small>` : ''}${unread ? '<i class="m-dot"></i>' : ''}</span></button>`;
    }).join('') : `<div class="m-empty">${t('m.noDms')}</div>`;
  }

  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-dm]');
    if (row) nav.push('chat', { kind: 'dm', dmId: Number(row.dataset.dm) });
  });
  onLongPress(list, '[data-dm]', (row) => {
    const d = state.dms.find((x) => x.id === Number(row.dataset.dm));
    if (d) openDmContextMenu(0, 0, d);
  });

  host.querySelector('#m-dm-notes')?.addEventListener('click', () => nav.push('notes', {}));
  host.querySelector('#m-filter').addEventListener('input', (e) => { filter = e.target.value.trim().toLowerCase(); paint(); });
  host.querySelector('#m-new').addEventListener('click', () => nav.push('newMessage'));
  host.querySelector('#m-friends').addEventListener('click', () => nav.push('friends'));
  host.querySelector('#m-addfriend').addEventListener('click', async () => {
    const username = await promptSheet({ title: t('m.addFriend'), placeholder: t('m.friendUsernamePh'), okLabel: t('m.send') });
    if (!username) return;
    try { await api.friendRequest(username); toast(t('m.friendRequestSent')); } catch (err) { handleError(err); }
  });

  const friendsBadge = host.querySelector('#m-friends-badge');
  function paintFriendsBadge() {
    const n = state.friends.pending.filter((f) => f.direction === 'incoming').length;
    friendsBadge.textContent = n > 99 ? '99+' : String(n);
    friendsBadge.classList.toggle('hidden', !n);
  }
  paintFriendsBadge();
  const offFriends = bus.on('state:friends', paintFriendsBadge);
  const offs = ['state:dms', 'state:readState', 'state:presence', 'state:annotations', 'state:notificationPrefs'].map((ev) => bus.on(ev, paint));
  paint();
  return { destroy: () => { offs.forEach((off) => off()); offFriends(); } };
}
