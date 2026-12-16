import { api } from '../../js/api.js';
import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { avatarHtml, escapeHtml, serverIconHtml, toast } from '../../js/utils.js';
import { notesName, notesIconHtml } from '../../js/notesLabel.js';
import { channelIsUnread,
  state, getKnownUser, isChannelMuted, serverPrefFor, setServers, removeServer, setReadState,
} from '../../js/state.js';
import { nav } from '../router.js';
import { ensureServerDetail, refreshServerDetailSilently } from '../data.js';
import { openScreeningSheet } from '../components/screeningSheet.js';
import { handleError } from '../lib/errors.js';
import { pickChannelLevel } from '../lib/notifLevel.js';
import { getPref, setPref } from '../lib/prefs.js';
import { onLongPress } from '../lib/longPress.js';
import { actionSheet, confirmSheet, promptSheet, openSheet } from '../components/bottomSheet.js';
import { PERMISSIONS, has, memberPermissionBits } from '../../js/permissions.js';
import { openServerSettings } from '../../js/views/serverSettings.js';
import { openEventsModal } from '../../js/views/events.js';
import { confirmLeaveRemote } from '../../js/views/remoteServer.js';
import { serverMenuItems, openServerContextMenu, openFolderContextMenu, resolveLayout, renderFolderGlyph, expandedFolders, reorderEntry, createFolderWithServers } from '../../js/views/serverRail.js';
import { channelMuteItem, moveChannel, moveCategory, createCategory, renameCategory, deleteCategory } from '../../js/views/sidebar.js';
import { openInviteMemberModal } from '../../js/views/dialogs.js';
import { confirmModal } from '../../js/views/modal.js';
import { inviteLinkFor } from '../../js/inviteHash.mjs';
import { presentMenu } from '../lib/menuSheet.js';
import { holdWhilePressed } from '../../js/pressGuard.mjs';

const TYPE_ICON = { public: 'hash', private: 'lock', announcement: 'megaphone', readonly: 'eye', voice: 'headphones', forum: 'messageSquare', stage: 'stage' };
const CHAT_TYPES = new Set(['public', 'private', 'announcement', 'readonly']);

const phoneServers = () => state.servers.filter((s) => s.site_mobile !== 0);

const serverUnread = (id) => {
  const d = state.serverDetail.get(id);
  return !!d && d.channels.some((c) => channelIsUnread(c) && !isChannelMuted(id, c.id));
};

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* insecure context or denied: fall back */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

const screeningShown = new Set(); // servers whose rules prompt was already offered this session

export function mountServersTab(host) {
  const wanted = state.lastServerId ?? Number(getPref('lastServer', 0));
  let sid = phoneServers().some((s) => s.id === wanted) ? wanted : (phoneServers()[0]?.id ?? null);
  let destroyed = false;
  host.innerHTML = '<div class="m-servers"><div class="m-rail" id="m-rail"></div><div class="m-chanpane" id="m-chanpane"></div></div>';
  const rail = host.querySelector('#m-rail');
  let railHidden = getPref('railHidden', null) === '1';
  rail.hidden = railHidden;
  const pane = host.querySelector('#m-chanpane');

  const railServer = (s) => `
      <button class="m-rail-item${s.id === sid ? ' active' : ''}" data-sid="${s.id}" aria-label="${escapeHtml(s.name)}">
        ${serverIconHtml(s, 44, s.id === sid)}${serverUnread(s.id) && s.id !== sid ? '<i class="m-rail-dot"></i>' : ''}
      </button>`;

  function railEntry(entry) {
    const shown = new Map(phoneServers().map((s) => [s.id, s]));
    if (entry.type === 'server') return shown.has(entry.id) ? railServer(shown.get(entry.id)) : '';
    const members = entry.servers.map((id) => shown.get(id)).filter(Boolean);
    if (!members.length) return '';
    const open = expandedFolders.has(entry.id);
    const unread = !open && members.some((s) => serverUnread(s.id));
    return `<div class="m-rail-folder" style="background:${escapeHtml(entry.color)}22">
      <button class="m-rail-item" data-folder="${escapeHtml(entry.id)}" aria-label="${escapeHtml(entry.name)}" aria-expanded="${open}">
        <span class="m-folder-icon" style="background:${open ? 'transparent' : escapeHtml(entry.color)}">${open ? icons.chevronDown(20) : renderFolderGlyph(entry, members)}</span>${unread ? '<i class="m-rail-dot"></i>' : ''}
      </button>${open ? members.map(railServer).join('') : ''}</div>`;
  }

  function paintRail() {
    rail.innerHTML = resolveLayout().map(railEntry).join('')
      + state.remoteServers.map((r) => `
      <button class="m-rail-item m-rail-remote${r.reachable === false ? ' offline' : ''}" data-remote="${r.peerId}:${r.serverId}" aria-label="${escapeHtml(r.name)}">
        <span class="m-remote-badge">${escapeHtml(Array.from(r.name || '?')[0].toUpperCase())}${icons.globe(12)}</span></button>`).join('')
      + `<button class="m-rail-item m-rail-add" id="m-add" aria-label="${t('m.addServer')}">${icons.plus(22)}</button>`;
  }

  async function paintPane() {
    const server = phoneServers().find((s) => s.id === sid);
    if (!server) { pane.innerHTML = `<div class="m-empty">${t('m.noServers')}</div>`; return; }
    state.lastServerId = sid;
    if (server.kind !== 'site') setPref('lastServer', sid);
    pane.innerHTML = `<div class="m-header"><button class="m-icon-btn" id="m-rail-toggle" aria-label="${t('m.toggleServerList')}">${icons.menu(20)}</button><h1>${escapeHtml(server.name)}</h1>
      <button class="m-icon-btn" id="m-srv-search" aria-label="${t('m.searchAction')}">${icons.search(20)}</button>
      <button class="m-icon-btn" id="m-srv-menu" aria-label="${escapeHtml(server.name)}">${icons.chevronDown(20)}</button></div>
      <div class="m-scroll" id="m-chans"><div class="m-empty">${t('m.loading')}</div></div>`;
    pane.querySelector('#m-rail-toggle').addEventListener('click', () => {
      railHidden = !railHidden;
      setPref('railHidden', railHidden ? '1' : null);
      rail.hidden = railHidden;
    });
    pane.querySelector('#m-srv-menu').addEventListener('click', () => openServerMenu(server));
    pane.querySelector('#m-srv-search').addEventListener('click', () => nav.push('search', { serverId: sid, entire: true }));
    let detail;
    try { detail = await ensureServerDetail(sid); } catch (err) { handleError(err, 'm.loadFailed'); return; }
    if (destroyed || sid !== server.id) return;
    paintChannels(detail);
    if (detail.onboarding && !screeningShown.has(sid)) {
      screeningShown.add(sid);
      openScreeningSheet({
        serverId: sid, serverName: server.name, onboarding: detail.onboarding,
        onDone: async () => { await refreshServerDetailSilently(sid); if (!destroyed) paintPane(); },
      });
    }
  }

  function chanRow(c) {
    const unread = channelIsUnread(c);
    const muted = isChannelMuted(sid, c.id);
    const on = unread && !muted;
    return `<button class="m-row m-chan${on ? ' unread' : ''}${muted ? ' muted' : ''}" data-cid="${c.id}">
      <span class="m-chan-icon">${c.icon_path ? `<img class="m-chan-img" src="${escapeHtml(c.icon_path)}" alt="">` : icons[TYPE_ICON[c.type] || 'hash'](20)}</span>
      <span class="m-grow"><b>${escapeHtml(c.name)}</b>${c.nsfw ? '<span class="nsfw-badge">18+</span>' : ''}${c.protect_flags ? `<span class="protect-badge" title="${escapeHtml(t('protection.badgeTitle'))}">${icons.shield(12)}</span>` : ''}</span>${on ? '<i class="m-dot"></i>' : ''}</button>${voiceRoster(c)}`;
  }

  // Who is currently in a voice or stage room, listed under the channel like the desktop sidebar.
  function voiceRoster(c) {
    if (c.type !== 'voice' && c.type !== 'stage') return '';
    const d = state.serverDetail.get(sid);
    const users = [...state.serverVoice].filter(([, chId]) => chId === c.id)
      .map(([userId]) => d?.members.find((m) => m.user.id === userId)?.user || getKnownUser(userId)).filter(Boolean);
    return users.length ? `<div class="m-voice-roster">${users.map((u) => `<span class="m-voice-user">${avatarHtml(u, 22)}<span>${escapeHtml(u.displayName)}</span></span>`).join('')}</div>` : '';
  }

  function openWelcome(detail) {
    const server = detail.server;
    const rows = (detail.welcomeChannels || []).map((wc) => {
      const ch = detail.channels.find((c) => c.id === wc.channel_id);
      return ch ? `<button class="m-row" data-wl="${ch.id}"><span class="m-sheet-icon">${escapeHtml(wc.emoji || '#')}</span>
        <span class="m-grow"><b>#${escapeHtml(ch.name)}</b>${wc.description ? `<small>${escapeHtml(wc.description)}</small>` : ''}</span>${icons.chevronRight(18)}</button>` : '';
    }).join('');
    openSheet({
      title: t('shell.welcomeToServer', { server: server.name }),
      html: `${server.welcome_message ? `<p class="m-welcome-text">${escapeHtml(server.welcome_message)}</p>` : ''}${rows || `<div class="m-empty">${t('shell.nothingHighlightedYet')}</div>`}`,
      onMount: (body, close) => body.addEventListener('click', (e) => {
        const r = e.target.closest('[data-wl]');
        if (!r) return;
        const c = detail.channels.find((x) => x.id === Number(r.dataset.wl));
        close();
        if (c) openChannel(c);
      }),
    });
  }

  function paintChannels(detail) {
    const box = pane.querySelector('#m-chans');
    if (!box) return;
    if (detail.server.kind === 'site') {
      box.innerHTML = `<div class="m-empty m-placeholder"><h2>${escapeHtml(detail.server.name)}</h2>
        <button class="btn btn-primary" id="m-open-site">${t('m.openSite')}</button></div>`;
      box.querySelector('#m-open-site').addEventListener('click', () => nav.push('site', { serverId: sid }));
      return;
    }
    const cats = detail.categories || [];
    const pref = serverPrefFor(sid);
    const channels = detail.channels.filter((c) => (!pref.hideMutedChannels || !isChannelMuted(sid, c.id))
      && (pref.showAllChannels !== false || channelIsUnread(c)));
    const manage = canManageChannels(detail);
    const groups = [
      { id: null, name: t('m.channels'), channels: channels.filter((c) => !c.category_id) },
      ...cats.map((cat) => ({ id: cat.id, name: cat.name, channels: channels.filter((c) => c.category_id === cat.id) })),
    ].filter((g) => g.channels.length || (g.id && manage));
    const welcome = detail.server.welcome_enabled
      ? `<button class="m-row m-chan" id="m-welcome"><span class="m-chan-icon">${icons.flag(20)}</span><span class="m-grow"><b>${t('shell.welcomeLabel')}</b></span></button>` : '';
    const notesRow = state.config.notesEnabled !== false
      ? `<button class="m-row m-chan" id="m-notes"><span class="m-chan-icon" data-notes-icon="20">${notesIconHtml(20)}</span><span class="m-grow"><b data-notes-label>${escapeHtml(notesName())}</b></span></button>` : '';
    box.innerHTML = notesRow + welcome + groups.map((g) => `<div class="m-section"${g.id ? ` data-cat="${g.id}"` : ''}>${escapeHtml(g.name)}</div>${g.channels.map(chanRow).join('')}`).join('')
      || `<div class="m-empty">${t('m.noResults')}</div>`;
    box.querySelector('#m-notes')?.addEventListener('click', () => nav.push('notes', {}));
    box.querySelector('#m-welcome')?.addEventListener('click', () => openWelcome(detail));
  }

  const currentChannel = (cid) => state.serverDetail.get(sid)?.channels.find((c) => c.id === cid);

  function openChannel(c) {
    if (c.type === 'voice' || c.type === 'stage') return nav.push('voice', { kind: 'channel', serverId: sid, channelId: c.id });
    if (c.type === 'forum') return nav.push('forum', { serverId: sid, channelId: c.id });
    if (!CHAT_TYPES.has(c.type)) return nav.push('placeholder', { name: c.name });
    return nav.push('chat', { kind: 'channel', serverId: sid, channelId: c.id });
  }

  function permissionsOf(d) {
    const isOwner = d.server.owner_id === state.me.id;
    const bits = memberPermissionBits(d.server, d.roles, d.members.find((m) => m.user.id === state.me.id), state.me.id);
    return { isOwner, bits };
  }
  function canManageChannels(d) {
    const { isOwner, bits } = permissionsOf(d);
    return isOwner || has(bits, PERMISSIONS.MANAGE_CHANNELS);
  }
  function canManageServer(d) {
    const { isOwner, bits } = permissionsOf(d);
    return isOwner || [PERMISSIONS.MANAGE_SERVER, PERMISSIONS.MANAGE_ROLES, PERMISSIONS.KICK_MEMBERS, PERMISSIONS.BAN_MEMBERS, PERMISSIONS.MANAGE_CHANNELS].some((p) => has(bits, p));
  }

  // Phones have no drag and drop: moving up and down, and picking a folder partner, replace it.
  function arrangeItems(serverId) {
    const layout = resolveLayout();
    const top = layout.findIndex((e) => e.type === 'server' && e.id === serverId);
    const key = (e) => [e.type, e.id];
    const others = layout.filter((e) => e.type === 'server' && e.id !== serverId).map((e) => state.servers.find((s) => s.id === e.id)).filter((s) => s && s.kind !== 'site');
    return [
      top > 0 && { label: t('m.moveUp'), onClick: () => reorderEntry('server', serverId, ...key(layout[top - 1])) },
      top >= 0 && top < layout.length - 1 && { label: t('m.moveDown'), onClick: () => reorderEntry(...key(layout[top + 1]), 'server', serverId) },
      top >= 0 && others.length > 0 && { label: t('m.newFolderWith'), submenu: others.map((o) => ({ label: o.name, onClick: () => createFolderWithServers(serverId, o.id) })) },
    ].filter(Boolean);
  }

  function inviteItem(d) {
    const code = d.server.invite_code;
    if (!code) return null;
    const copy = (text) => async () => { await copyText(text); toast(t('m.copied')); };
    const forCode = (c) => [{ label: `${t('m.copyInvite')}: ${c}`, onClick: copy(c) }, { label: t('invites.copyLink'), onClick: copy(inviteLinkFor(c)) }];
    return { label: t('sidebar.inviteMenuItem'), icon: icons.userPlus, submenu: d.server.vanity_code
      ? [{ label: t('sidebar.inviteKindVanity'), submenu: forCode(d.server.vanity_code) }, { label: t('sidebar.inviteKindRandom'), submenu: forCode(code) }]
      : forCode(code) };
  }

  async function openServerMenu(server) {
    if (server.kind === 'site') return openServerContextMenu(0, 0, server.id);
    let d;
    try { d = await ensureServerDetail(server.id); } catch (err) { handleError(err, 'm.loadFailed'); return; }
    const invite = inviteItem(d);
    const base = serverMenuItems(server).filter((it) => it.label !== t('sidebar.inviteMenuItem'));
    const manage = canManageChannels(d);
    await presentMenu([
      ...base.slice(0, 1),
      invite,
      { label: t('sidebar.eventsMenuItem'), icon: icons.calendar, onClick: () => openEventsModal(d.server, { canManage: canManageServer(d), channels: d.channels }) },
      canManageServer(d) && { label: t('sidebar.serverSettingsMenuItem'), icon: icons.gear, onClick: () => openServerSettings(server.id) },
      manage && { label: t('sidebar.createChannelMenuItem'), icon: icons.plus, onClick: () => openServerSettings(server.id, { tab: 'channels', createNew: true }) },
      manage && { label: t('sidebar.createCategoryMenuItem'), icon: icons.plus, onClick: () => createCategory(server.id) },
      ...arrangeItems(server.id),
      ...base.slice(1),
    ], server.name);
  }

  const repaintPane = () => { const d = state.serverDetail.get(sid); if (d) paintChannels(d); };

  async function openChannelMenu(c) {
    const d = state.serverDetail.get(sid);
    const serverId = sid;
    const manage = canManageChannels(d);
    const siblings = d.channels.filter((x) => (x.category_id || null) === (c.category_id || null));
    const at = siblings.findIndex((x) => x.id === c.id);
    const move = (categoryId, beforeId) => moveChannel(serverId, d.channels, c.id, categoryId, beforeId, repaintPane);
    const targets = [{ id: null, name: t('m.channels') }, ...(d.categories || [])].filter((cat) => cat.id !== (c.category_id || null));
    await presentMenu([
      { label: t('m.markRead'), icon: icons.check, onClick: () => { if (c.last_message_id) { setReadState('channel', c.id, c.last_message_id); api.markRead('channel', c.id, c.last_message_id).catch(() => {}); } for (const [threadId, th] of [...state.threadsUnread]) { if (th.channelId !== c.id) continue; setReadState('thread', threadId, th.lastId); api.markRead('thread', threadId, th.lastId).catch(() => {}); } } },
      { label: t('m.notifLevel'), icon: icons.bell, onClick: () => pickChannelLevel(c.id, `#${c.name}`) },
      channelMuteItem(c),
      manage && { label: t('sidebar.channelSettingsMenuItem'), icon: icons.gear, onClick: () => openServerSettings(serverId, { tab: 'channels', focusChannelId: c.id }) },
      manage && { label: t('serverSettings.permissionsLabel'), icon: icons.shield, onClick: () => openServerSettings(serverId, { tab: 'channels', permissionsChannelId: c.id }) },
      manage && c.type === 'private' && { label: t('shell.inviteMemberTitle'), icon: icons.userPlus, onClick: () => openInviteMemberModal(serverId, c) },
      manage && at > 0 && { label: t('m.moveUp'), onClick: () => move(c.category_id, siblings[at - 1].id) },
      manage && at < siblings.length - 1 && { label: t('m.moveDown'), onClick: () => move(c.category_id, siblings[at + 2]?.id ?? null) },
      manage && targets.length > 0 && { label: t('m.moveToCategory'), submenu: targets.map((cat) => ({ label: cat.name, onClick: () => move(cat.id, null) })) },
      manage && { label: t('serverSettings.deleteChannelLabel'), icon: icons.trash, danger: true, onClick: () => confirmModal({
        title: t('serverSettings.deleteChannelLabel'),
        message: t('serverSettings.deleteChannelConfirmMessage', { channel: escapeHtml(c.name) }),
        confirmLabel: t('serverSettings.deleteChannelLabel'),
        async onConfirm() {
          try { await api.deleteChannel(serverId, c.id); await refreshServerDetailSilently(serverId); } catch (err) { handleError(err, 'serverSettings.couldNotDeleteChannelError'); }
        },
      }) },
    ], `#${c.name}`);
  }

  async function openCategoryMenu(category) {
    const d = state.serverDetail.get(sid);
    const serverId = sid;
    if (!canManageChannels(d)) return;
    const at = d.categories.indexOf(category);
    const move = (beforeId) => moveCategory(serverId, d.categories, category.id, beforeId, repaintPane);
    await presentMenu([
      { label: t('sidebar.createChannelMenuItem'), icon: icons.plus, onClick: () => openServerSettings(serverId, { tab: 'channels', createNew: true }) },
      { label: t('sidebar.renameCategoryMenuItem'), icon: icons.edit, onClick: () => renameCategory(serverId, category) },
      at > 0 && { label: t('m.moveUp'), onClick: () => move(d.categories[at - 1].id) },
      at < d.categories.length - 1 && { label: t('m.moveDown'), onClick: () => move(d.categories[at + 2]?.id ?? null) },
      { label: t('sidebar.deleteCategoryMenuItem'), icon: icons.trash, danger: true, onClick: () => deleteCategory(serverId, category) },
    ], category.name);
  }

  async function openAddServer() {
    const id = await actionSheet({ title: t('m.addServer'), items: [
      { id: 'create', icon: icons.plus(20), label: t('m.createServer') },
      { id: 'join', icon: icons.users(20), label: t('m.joinServer') },
      { id: 'discover', icon: icons.search(20), label: t('m.discoverServers') },
    ] });
    try {
      if (id === 'create') {
        const name = await promptSheet({ title: t('m.createServer'), placeholder: t('m.serverNamePh'), okLabel: t('m.createBtn') });
        if (name) { const res = await api.createServer({ name }); setServers((await api.listServers()).servers); sid = res.server.id; refreshAll(); }
      } else if (id === 'join') {
        const code = await promptSheet({ title: t('m.joinServer'), placeholder: t('m.inviteCodePh'), okLabel: t('m.joinBtn') });
        if (code) { const res = await api.joinServer(code); setServers((await api.listServers()).servers); sid = res.server?.id ?? sid; refreshAll(); }
      } else if (id === 'discover') {
        const res = await api.discoverServers('');
        const pick = await actionSheet({ title: t('m.discoverServers'), items: res.servers.map((s) => ({ id: String(s.id), label: s.name, sub: s.description || '' })) });
        if (pick) { await api.joinPublicServer(Number(pick)); setServers((await api.listServers()).servers); sid = Number(pick); refreshAll(); }
      }
    } catch (err) { handleError(err); }
  }

  function refreshAll() { paintRail(); paintPane(); }

  rail.addEventListener('click', (e) => {
    if (e.target.closest('#m-add')) return openAddServer();
    const rem = e.target.closest('[data-remote]');
    if (rem) { const [peerId, serverId] = rem.dataset.remote.split(':').map(Number); return nav.push('remote', { peerId, serverId }); }
    const folder = e.target.closest('[data-folder]')?.dataset.folder;
    if (folder) {
      if (!expandedFolders.delete(folder)) expandedFolders.add(folder);
      return paintRail();
    }
    const b = e.target.closest('[data-sid]');
    if (b && Number(b.dataset.sid) !== sid) { sid = Number(b.dataset.sid); refreshAll(); }
  });
  pane.addEventListener('click', (e) => {
    const row = e.target.closest('[data-cid]');
    const c = row && currentChannel(Number(row.dataset.cid));
    if (c) openChannel(c);
  });
  onLongPress(rail, '[data-remote]', (btn) => {
    const [peerId, serverId] = btn.dataset.remote.split(':').map(Number);
    const entry = state.remoteServers.find((r) => r.peerId === peerId && r.serverId === serverId);
    if (entry) confirmLeaveRemote(entry);
  });
  onLongPress(rail, '[data-sid]', (btn) => { const s = state.servers.find((x) => x.id === Number(btn.dataset.sid)); if (s) openServerMenu(s); });
  onLongPress(rail, '[data-folder]', (btn) => openFolderContextMenu(0, 0, btn.dataset.folder));
  onLongPress(pane, '[data-cid]', (row) => { const c = currentChannel(Number(row.dataset.cid)); if (c) openChannelMenu(c); });
  onLongPress(pane, '[data-cat]', (row) => { const c = state.serverDetail.get(sid)?.categories.find((x) => x.id === Number(row.dataset.cat)); if (c) openCategoryMenu(c); });

  const redrawRail = holdWhilePressed(rail, paintRail);
  const redrawChannels = holdWhilePressed(pane, () => { const d = state.serverDetail.get(sid); if (d) paintChannels(d); });
  const redrawAll = holdWhilePressed(host, () => { if (!phoneServers().some((s) => s.id === sid)) sid = phoneServers()[0]?.id ?? null; refreshAll(); });
  const offs = [
    bus.on('state:remoteServers', redrawRail),
    bus.on('state:serverLayout', redrawRail),
    bus.on('m:showServer', (id) => { sid = id; refreshAll(); }),
    bus.on('state:servers', redrawAll),
    bus.on('state:serverVoice', redrawChannels),
    bus.on('state:channelActivity', () => { redrawRail(); redrawChannels(); }),
    bus.on('state:threads', () => { redrawRail(); redrawChannels(); }),
    bus.on('state:readState', () => { redrawRail(); redrawChannels(); }),
    bus.on('state:serverDetail', (id) => { redrawRail(); if (id === sid) redrawChannels(); }),
    bus.on('state:notificationPrefs', redrawChannels),
    bus.on('state:serverPrefs', redrawChannels),
  ];
  refreshAll();
  return { destroy: () => { destroyed = true; redrawAll.cancel(); redrawRail.cancel(); redrawChannels.cancel(); offs.forEach((off) => off()); } };
}
