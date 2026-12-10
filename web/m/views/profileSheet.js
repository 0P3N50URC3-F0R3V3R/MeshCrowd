import { api } from '../../js/api.js';
import { t } from '../../js/i18n.js';
import { renderBio } from '../../js/bioMarkup.mjs';
import { nameAttrs, personalFx } from '../../js/nameStyle.js';
import { escapeHtml, avatarHtml, customStatusLabel, toast, bannerStyle, cardStyle, initials } from '../../js/utils.js';
import { rankFor, nameColorFor, restrictionsFor, cardNameFx, cardBioHtml, openReportModal, shareProfile, moderationItems } from '../../js/views/profile.js';
import { openFullProfile } from '../../js/views/fullProfile.js';
import { state, setFriends, setDms, presenceFor } from '../../js/state.js';
import { icons } from '../../js/icons.js';
import { nav } from '../router.js';
import { handleError } from '../lib/errors.js';
import { openEditProfile } from '../lib/editProfile.js';
import { openSheet } from '../components/bottomSheet.js';
import { userActionItems } from '../../js/views/userMenu.js';
import { presentMenu } from '../lib/menuSheet.js';

function relation(userId) {
  if (state.friends.friends.some((f) => f.user.id === userId)) return 'friend';
  if (state.friends.blocked.some((f) => f.user.id === userId)) return 'blocked';
  const p = state.friends.pending.find((f) => f.user.id === userId);
  return p ? `pending-${p.direction}` : 'none';
}

export async function openProfileSheet(userId, { asStranger = false, serverId = null } = {}) {
  let user;
  asStranger = asStranger && userId === state.me.id;
  try { user = asStranger ? (await api.getUser(userId, { as: 'stranger' })).user : presenceFor((await api.getUser(userId)).user); } catch (err) { handleError(err, 'm.loadFailed'); return; }
  const self = userId === state.me.id;
  const rel = relation(userId);
  const status = user.status === 'invisible' ? 'offline' : (user.status || 'offline');
  const rank = rankFor(serverId, userId);
  const nameColor = nameColorFor(serverId, userId);
  const restr = restrictionsFor(serverId, userId);
  const mutualServers = user.mutualServers || [];
  async function run(a) {
    try {
      if (a === 'add') { await api.friendRequest(user.username); toast(t('m.friendRequestSent')); }
      if (a === 'accept') await api.friendAccept(userId);
      setFriends(await api.friends());
    } catch (err) { handleError(err); }
  }

  const menuItems = () => (self ? [
    { label: t('profile.editProfileButton'), onClick: () => openEditProfile() },
    { label: t('profile.viewFullProfileMenuItem'), onClick: () => openFullProfile(userId, { serverId }) },
    { label: t('profile.viewAsStrangerMenuItem'), onClick: () => openProfileSheet(userId, { asStranger: true, serverId }) },
    { label: t('profile.shareProfileMenuItem'), onClick: () => shareProfile(user) },
  ] : [
    ...(rel === 'none' ? [{ label: t('m.addFriend'), onClick: () => run('add') }] : []),
    ...(rel === 'pending-incoming' ? [{ label: t('m.accept'), onClick: () => run('accept') }] : []),
    // The first entry of the shared menu opens the profile, which is already on screen.
    { label: t('profile.viewFullProfileMenuItem'), onClick: () => openFullProfile(userId, { serverId }) },
    { label: t('profile.shareProfileMenuItem'), onClick: () => shareProfile(user) },
    ...userActionItems(user, { withMessage: true, onReport: openReportModal }).slice(1),
    ...moderationItems(serverId, userId, user),
  ]);

  openSheet({
    html: `<div class="m-profile">
        <div class="profile-preview m-profile-card" style="max-width:none;margin-top:0;text-align:left">
          <div class="pp-banner" style="${bannerStyle(user)}"></div>
          ${asStranger ? '' : `<div class="pp-icons-row"><button class="btn-icon pp-icon-btn" data-more title="${t('profile.moreTitle')}">${icons.kebab(20)}</button></div>`}
          <div class="pp-body" style="${cardStyle(user)}">
            <div style="position:relative;width:68px">
              ${avatarHtml(user, 68, true).replace('class="avatar', 'class="avatar pp-avatar').replace('avatar-fallback', 'avatar-fallback pp-avatar')}
              <div class="status-dot ${status}" style="position:absolute;bottom:2px;right:-2px;width:14px;height:14px"></div>
            </div>
            <div${nameAttrs(cardNameFx(user, restr, nameColor), 'pp-name')}>${escapeHtml(user.displayName)}</div>
            <div class="pp-username">@${escapeHtml(user.username)}${user.isBot ? `<span class="bot-badge">${t('bots.badge')}</span>` : ''}</div>
            ${customStatusLabel(user) ? `<div class="pp-username">${escapeHtml(customStatusLabel(user))}</div>` : ''}
            ${rank ? `<div class="pp-rank" ${rank.color ? `style="color:${rank.color}"` : ''}>${icons.shield(12)} ${escapeHtml(rank.label)}</div>` : ''}
            ${mutualServers.length ? `<div class="pp-mutual">${icons.users(13)} ${mutualServers.length} ${mutualServers.length === 1 ? t('profile.mutualServerSingular') : t('profile.mutualServerPlural')}
              <span class="pp-ms-icons">${mutualServers.slice(0, 8).map((s) => `<span class="pp-ms" title="${escapeHtml(s.name)}">${s.icon_path ? `<img class="anim-hover" src="${escapeHtml(s.icon_path)}" alt="">` : escapeHtml(initials(s.name))}</span>`).join('')}${mutualServers.length > 8 ? `<span class="pp-ms-more">+${mutualServers.length - 8}</span>` : ''}</span></div>` : ''}
            ${user.bio !== undefined ? `<div class="pp-bio">${cardBioHtml(user, restr)}</div>` : ''}
          </div>
        </div>
        ${asStranger ? `<p class="m-profile-bio"><i>${escapeHtml(t('profile.viewingAsStranger'))}</i></p>` : ''}
        ${!self && user.canMessage ? `<input class="input m-profile-quick" maxlength="2000" enterkeyhint="send" placeholder="${escapeHtml(t('profile.messageInputPlaceholder', { name: user.displayName }))}">` : ''}</div>`,
    onMount: (body, close) => {
      body.querySelector('[data-more]')?.addEventListener('click', async () => {
        close();
        await presentMenu(menuItems(), user.displayName);
      });
      body.querySelector('.m-profile-quick')?.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        const input = e.currentTarget;
        const content = input.value.trim();
        if (!content) return;
        input.disabled = true;
        try {
          const { dmId } = await api.openDm(userId);
          await api.sendDmMessage(dmId, { content });
          setDms((await api.listDms()).dms);
          close();
          nav.push('chat', { kind: 'dm', dmId });
        } catch (err) { input.disabled = false; handleError(err); }
      });
    },
  });
}
