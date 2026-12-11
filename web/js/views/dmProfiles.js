import { bus } from '../bus.js';
import { api } from '../api.js';
import { state, presenceFor, annotationFor } from '../state.js';
import { icons } from '../icons.js';
import { nameAttrs, personalFx } from '../nameStyle.js';
import { avatarHtml, initials, escapeHtml, toast, apiErrorMessage, bannerStyle, cardStyle } from '../utils.js';
import { openContextMenu } from './modal.js';
import { t } from '../i18n.js';
import { openFullProfile } from './fullProfile.js';
import { openReportModal, cardBioHtml } from './profile.js';
import { userActionItems, confirmRemoveFriend } from './userMenu.js';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

// The right column of a conversation: one profile card for the other person, two to a screen in a group.
export function mountDmProfiles(container, dmId) {
  const root = document.createElement('div');
  root.className = 'dm-profiles';
  container.appendChild(root);
  const details = new Map();
  let destroyed = false;

  const members = () => state.dms.find((d) => d.id === dmId)?.members || [];
  const userFor = (member) => presenceFor(details.get(member.id) || member);

  function cardHtml(member) {
    const user = userFor(member);
    const status = user.status === 'invisible' ? 'offline' : (user.status || 'offline');
    const friend = state.friends.friends.some((f) => f.user.id === user.id);
    const pending = state.friends.pending.some((f) => f.user.id === user.id);
    const nickname = annotationFor(user.id)?.nickname;
    const mutual = user.mutualServers || [];
    return `
      <div class="profile-preview dmp-card" data-user-card="${user.id}">
        <div class="pp-banner" style="${bannerStyle(user)}"></div>
        <div class="pp-icons-row">
          ${friend
            ? `<button class="btn-icon pp-icon-btn" data-act="friend" title="${t('fullProfile.friendsTitle')}">${icons.users(16)}</button>`
            : pending ? '' : `<button class="btn-icon pp-icon-btn" data-act="add" title="${t('profile.addFriendTitle')}">${icons.userPlus(16)}</button>`}
          <button class="btn-icon pp-icon-btn" data-act="more" title="${t('profile.moreTitle')}">${icons.kebab(16)}</button>
        </div>
        <div class="pp-body" style="${cardStyle(user)}">
          <div class="dmp-avatar">
              ${avatarHtml(user, 68, true).replace('class="avatar', 'class="avatar pp-avatar').replace('avatar-fallback', 'avatar-fallback pp-avatar')}
              <div class="status-dot ${status}" style="position:absolute;bottom:2px;right:-2px;width:14px;height:14px"></div>
          </div>
          <div class="dmp-scroll">
            <div${nameAttrs(personalFx(user), 'pp-name')}>${escapeHtml(nickname || user.displayName)}</div>
            <div class="pp-username">@${escapeHtml(user.username)}${user.isBot ? `<span class="bot-badge">${t('bots.badge')}</span>` : ''}</div>
            ${user.customStatusText ? `<div class="pp-username">${user.customStatusEmoji ? `${escapeHtml(user.customStatusEmoji)} ` : ''}${escapeHtml(user.customStatusText)}</div>` : ''}
            ${mutual.length ? `
              <div class="pp-mutual">
                <span class="pp-ms-icons">${mutual.slice(0, 5).map((s) => `<button type="button" class="pp-ms" data-ms="${s.id}" title="${escapeHtml(s.name)}">${s.icon_path ? `<img class="anim-hover" src="${escapeHtml(s.icon_path)}" alt="" draggable="false">` : escapeHtml(initials(s.name))}</button>`).join('')}</span>
                ${mutual.length} ${mutual.length === 1 ? t('profile.mutualServerSingular') : t('profile.mutualServerPlural')}
              </div>` : ''}
            ${user.bio ? `<div class="pp-bio">${cardBioHtml(user, [])}</div>` : ''}
            ${user.createdAt ? `<div class="dmp-label">${t('fullProfile.memberSince')}</div><div class="pp-bio dmp-since">${escapeHtml(fmtDate(user.createdAt))}</div>` : ''}
          </div>
          <button type="button" class="btn btn-secondary dmp-full" data-act="full">${t('profile.viewFullProfileMenuItem')}</button>
        </div>
      </div>`;
  }

  let shown = '';
  function draw() {
    if (destroyed) return;
    const list = members();
    const html = list.map(cardHtml).join('');
    // Presence and list events fire often; rebuilding an unchanged column would restart its animations.
    if (html === shown) return;
    shown = html;
    const top = root.scrollTop;
    root.classList.toggle('group', list.length > 1);
    root.innerHTML = html;
    root.scrollTop = top;
  }

  function load() {
    for (const member of members()) {
      if (details.has(member.id)) continue;
      details.set(member.id, null);
      api.getUser(member.id).then((res) => { details.set(member.id, res.user); draw(); }).catch(() => details.delete(member.id));
    }
  }

  root.addEventListener('click', async (e) => {
    const server = e.target.closest('[data-ms]');
    if (server) return bus.emit('ui:navigate', { type: 'server', serverId: Number(server.dataset.ms) });
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = Number(btn.closest('[data-user-card]').dataset.userCard);
    const user = userFor(members().find((m) => m.id === id));
    const rect = btn.getBoundingClientRect();
    if (btn.dataset.act === 'full') openFullProfile(id);
    else if (btn.dataset.act === 'friend') openContextMenu(rect.left, rect.bottom + 4, [{ label: t('userMenu.removeFriend'), danger: true, onClick: () => confirmRemoveFriend(user) }]);
    else if (btn.dataset.act === 'add') {
      try { await api.friendRequest(user.username); toast(t('profile.friendRequestSent')); } catch (err) { toast(apiErrorMessage(err, t('profile.friendRequestError')), { type: 'error' }); }
    } else openContextMenu(rect.left, rect.bottom + 4, userActionItems(user, { openProfile: openFullProfile, withMessage: members().length > 1, onReport: openReportModal }));
  });

  const offs = ['state:presence', 'state:friends', 'state:annotations'].map((ev) => bus.on(ev, draw));
  offs.push(bus.on('state:dms', () => { load(); draw(); }));
  load();
  draw();

  return {
    destroy() {
      destroyed = true;
      offs.forEach((off) => off());
      root.remove();
    },
  };
}
