import { api } from '../../js/api.js';
import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml, avatarHtml, customStatusLabel, toast } from '../../js/utils.js';
import { state, setFriends, presenceFor, nameFor, setFriendVoice, setFriendVoiceBulk } from '../../js/state.js';
import { userActionItems } from '../../js/views/userMenu.js';
import { openReportModal } from '../../js/views/profile.js';
import { friendVoiceView } from '../../js/friendVoice.mjs';
import { onLongPress } from '../lib/longPress.js';
import { presentMenu } from '../lib/menuSheet.js';
import { nav } from '../router.js';
import { handleError } from '../lib/errors.js';
import { openDmWith } from '../lib/dmOpen.js';
import { promptSheet } from '../components/bottomSheet.js';
import { openProfileSheet } from './profileSheet.js';

export function mountFriends(el) {
  el.innerHTML = `<div class="m-header"><button class="m-icon-btn" id="m-back">${icons.arrowLeft(22)}</button><h1>${t('m.friends')}</h1>
    <button class="m-icon-btn" id="m-add" aria-label="${t('m.addFriend')}">${icons.plus(22)}</button></div><div class="m-scroll" id="m-fl"></div>`;
  const box = el.querySelector('#m-fl');
  el.querySelector('#m-back').addEventListener('click', () => nav.back());

  const row = (f, actions) => `<div class="m-row" data-uid="${f.user.id}">${avatarHtml(f.user, 40)}
    <span class="m-grow"><b>${escapeHtml(f.user.displayName)}</b><small>@${escapeHtml(f.user.username)}${customStatusLabel(f.user) ? ` · ${escapeHtml(customStatusLabel(f.user))}` : ''}</small>${voiceLine(f.user.id)}</span>${actions}</div>`;
  const voiceLine = (userId) => {
    const ch = state.friendVoice.get(userId);
    if (!ch) return '';
    const v = friendVoiceView(ch);
    const where = v.generic ? t('activityPanel.inVoiceCall') : `${v.name}${v.serverName ? ` · ${v.serverName}` : ''}`;
    return `<small${v.generic ? '' : ` data-voice="${v.serverId}:${v.channelId}"`}>${icons.headphones(12)} ${escapeHtml(where)}</small>`;
  };
  const btn = (a, icon, label) => `<button class="m-icon-btn" data-a="${a}" aria-label="${label}">${icon}</button>`;

  function paint() {
    const f = state.friends;
    const online = f.friends.filter((x) => (presenceFor(x.user).status || 'offline') !== 'offline');
    const offline = f.friends.filter((x) => !online.includes(x));
    const section = (key, n, rows) => (n ? `<div class="m-section">${t(key, { n })}</div>${rows}` : '');
    box.innerHTML = section('m.friendsPending', f.pending.length, f.pending.map((x) => row(x, x.direction === 'incoming'
      ? btn('accept', icons.check(20), t('m.accept')) + btn('remove', icons.x(20), t('m.decline'))
      : btn('remove', icons.x(20), t('m.cancel')))).join(''))
      + section('m.friendsOnline', online.length, online.map((x) => row(x, btn('dm', icons.messageSquare(20), t('m.sendMessage')))).join(''))
      + section('m.friendsOffline', offline.length, offline.map((x) => row(x, btn('dm', icons.messageSquare(20), t('m.sendMessage')))).join(''))
      + section('m.friendsBlocked', f.blocked.length, f.blocked.map((x) => row(x, btn('remove', icons.x(20), t('m.unblockUser')))).join(''))
      || `<div class="m-empty">${t('m.noFriends')}</div>`;
  }

  box.addEventListener('click', async (e) => {
    const rowEl = e.target.closest('[data-uid]');
    if (!rowEl) return;
    const id = Number(rowEl.dataset.uid);
    const voice = e.target.closest('[data-voice]');
    if (voice) { const [serverId, channelId] = voice.dataset.voice.split(':').map(Number); return nav.push('voice', { kind: 'channel', serverId, channelId }); }
    const a = e.target.closest('[data-a]')?.dataset.a;
    try {
      if (a === 'dm') return openDmWith(id);
      if (a === 'accept') {
        await api.friendAccept(id);
        const f = state.friends;
        const accepted = f.pending.find((x) => x.user.id === id);
        if (accepted) setFriends({ ...f, pending: f.pending.filter((x) => x !== accepted), friends: [...f.friends, { ...accepted, status: 'accepted' }] });
      }
      else if (a === 'remove') await api.friendRemove(id);
      else return openProfileSheet(id);
      setFriends(await api.friends());
    } catch (err) { handleError(err); }
  });
  onLongPress(box, '[data-uid]', (node) => {
    const f = state.friends;
    const hit = [...f.friends, ...f.pending, ...f.blocked].find((x) => x.user.id === Number(node.dataset.uid));
    if (hit) presentMenu(userActionItems(hit.user, { openProfile: (id) => openProfileSheet(id), withMessage: true, onReport: openReportModal }), nameFor(hit.user));
  });
  el.querySelector('#m-add').addEventListener('click', async () => {
    const username = await promptSheet({ title: t('m.addFriend'), placeholder: t('m.friendUsernamePh'), okLabel: t('m.send') });
    if (!username) return;
    try { await api.friendRequest(username); toast(t('m.friendRequestSent')); setFriends(await api.friends()); } catch (err) { handleError(err); }
  });
  const offs = ['state:friends', 'state:presence', 'state:friendVoice', 'state:annotations'].map((ev) => bus.on(ev, paint));
  offs.push(bus.on('ws:friend_voice', ({ userId, channel }) => setFriendVoice(userId, channel)));
  api.friendsVoiceActivity().then((res) => setFriendVoiceBulk(res.activity)).catch(() => {});
  paint();
  return { destroy: () => offs.forEach((off) => off()) };
}
