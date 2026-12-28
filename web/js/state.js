import { bus } from './bus.js';
import { gridAllows } from './notifyGrid.mjs';

// Single in-memory store for everything the shell needs across views. Not reactive/proxied —
// mutate via the helpers below, which emit bus events that views subscribe to individually.
export const state = {
  me: null, // current user, camelCase (from toPublicUser)
  config: { maxUploadMb: 25, maxMessageChars: 15000 },

  servers: [], // raw rows: {id, name, icon_path, owner_id, invite_code, created_at}
  remoteServers: [], // ledger of servers owned by paired instances: {peerId, serverId, name, domain, reachable}
  serverDetail: new Map(), // serverId -> {server, channels, roles, members}

  dms: [], // [{id, isGroup, name, members, lastMessage}]

  friends: { friends: [], pending: [], blocked: [] },

  presence: new Map(), // userId -> user (latest known camelCase user incl. status)

  notificationPrefs: new Map(), // "channel:1" | "dm:2" -> 'all'|'mentions'|'mute'

  notificationMuteUntil: new Map(), // same keys -> ISO time a timed mute ends (absent = no expiry)
  userAnnotations: new Map(), // targetUserId -> { note, nickname, ignored } (private to this user)
  dmPrefs: new Map(), // dmId -> { pinned, favorite, hidden }
  bookmarkIds: new Set(), // message ids this user saved
  serverPrefs: new Map(), // serverId -> { notifLevel, mutedUntil, hideMutedChannels, showAllChannels, allowDms }
  threadsUnread: new Map(), // threadId -> { channelId, lastId } for threads with messages this user has not read
  pinsUnseen: new Map(), // "channel:1" -> newest pin time the user has not looked at yet
  pinSeenAt: new Map(), // "channel:1" -> when this session last opened that pin list
  readState: new Map(), // "channel:1" | "dm:2" -> last message id this user has read there
  uiPrefs: {}, // /api/users/me/ui-prefs — layout + unread-line preferences (see unreadLine.mjs for defaults)

  view: { type: 'home' }, // {type:'home'} | {type:'dm', dmId} | {type:'server', serverId, channelId} | {type:'friends', tab}
  lastServerId: null, // most recently viewed server id — survives navigating to Home/Friends/DMs, used to scope the activity-panel search

  membersCollapsed: false,

  wsConnected: true, // flips false while the WebSocket is down (see ws.js reconnect logic)

  // Mute/deafen live here (not inside voice.js's own closure) so the persistent user-bar
  // controls work regardless of whether a voice panel happens to be mounted, and so the setting
  // carries over into the next channel joined instead of resetting to unmuted every time.
  voice: { serverId: null, channelId: null, channelName: null, dmId: null, dmName: null, muted: false, deafened: false },

  // Server rail grouping (folders), synced with the server so it's the same on every device —
  // see setServerLayout/serverLayout below.
  serverLayout: [], // [{type:'server', id} | {type:'folder', id, name, color, servers:[serverId,...]}]

  // Right-side "Activity" panel shown on the Home/Friends view (Discord's "Active Now"):
  // recent mentions/DMs/etc (from the same events that already drive notifications) plus which
  // friends are currently in a voice channel.
  activityFeed: [], // [{id, kind:'mention'|'dm'|'channel', title, body, scopeType, scopeId, createdAt}], newest first, capped
  friendVoice: new Map(), // userId -> {id, name, serverId, serverName} | absent if not in voice

  // Who, among the currently-open server's members, is in a (visible-to-me) voice channel right
  // now — drives the small "in a call" indicator in the member list. userId -> channelId.
  serverVoice: new Map(),
};

export function setWsConnected(connected) {
  if (state.wsConnected === connected) return;
  state.wsConnected = connected;
  bus.emit('state:connection', connected);
}

export function setMe(user) {
  state.me = user;
  bus.emit('state:me');
}

export function upsertPresence(user) {
  if (!user) return;
  state.presence.set(user.id, user);
  bus.emit('state:presence', user);
}

export function presenceFor(user) {
  if (!user) return user;
  const live = state.presence.get(user.id);
  // Merge, don't replace: the presence map only ever holds volatile fields from `presence` WS
  // events (status/customStatus*), built with areFriends:false — overwriting the whole object
  // would clobber fields like `bio` that a direct fetch correctly returned for a friend.
  return live ? { ...user, ...live } : user;
}

// Best-effort username/avatar lookup for a userId we don't necessarily have live presence for
// yet (e.g. a typing indicator from someone who hasn't sent a presence event this session).
// Falls back through whatever member lists we currently have loaded.
export function getKnownUser(userId) {
  if (state.presence.has(userId)) return state.presence.get(userId);
  for (const detail of state.serverDetail.values()) {
    const found = detail.members?.find((m) => m.user.id === userId);
    if (found) return found.user;
  }
  for (const dm of state.dms) {
    const found = dm.members?.find((u) => u.id === userId);
    if (found) return found;
  }
  return null;
}

export function setServers(servers) {
  state.servers = servers;
  bus.emit('state:servers');
}

export function setRemoteServers(servers) {
  state.remoteServers = servers;
  bus.emit('state:remoteServers');
}

export function upsertServer(server) {
  const idx = state.servers.findIndex((s) => s.id === server.id);
  if (idx === -1) state.servers.push(server);
  else state.servers[idx] = server;
  const detail = state.serverDetail.get(server.id);
  if (detail) detail.server = server;
  bus.emit('state:servers');
}

export function removeServer(serverId) {
  state.servers = state.servers.filter((s) => s.id !== serverId);
  state.serverDetail.delete(serverId);
  bus.emit('state:servers');
}

export function setServerDetail(serverId, detail) {
  state.serverDetail.set(serverId, detail);
  bus.emit('state:serverDetail', serverId);
}

export function getServerDetail(serverId) {
  return state.serverDetail.get(serverId);
}

// Keeps a channel's last_message_id current in every loaded server's detail even while that
// server's own sidebar isn't mounted (sidebar.js does the same bump, but only while it's the
// visible one) — without this, the global unread badge (tray icon/favicon, see shell.js
// pushUnreadBadge) never notices messages arriving in a server the user isn't currently looking
// at, which defeats the point of a tray badge.
export function noteChannelMessage(channelId, messageId) {
  for (const detail of state.serverDetail.values()) {
    const ch = detail.channels.find((c) => c.id === channelId);
    if (ch) { ch.last_message_id = messageId; bus.emit('state:channelActivity', channelId); return; }
  }
}

export function setDms(dms) {
  state.dms = dms;
  bus.emit('state:dms');
}

export function upsertDmPreview(dmId, message) {
  const dm = state.dms.find((d) => d.id === dmId);
  if (dm) {
    dm.lastMessage = message;
    bus.emit('state:dms');
    return;
  }
  // Unknown DM — a dm_create event should normally arrive first, but don't silently drop the
  // message if it doesn't (e.g. lost the race, or an older server): ask the shell to resync.
  bus.emit('dms:unknownScope', dmId);
}

// Adds a DM conversation the server just told us we were added to (a fresh 1:1 or group DM).
// No-op if we already know about it (e.g. we were the one who created it).
export function upsertDm(dm) {
  if (!dm || state.dms.some((d) => d.id === dm.id)) return;
  state.dms.push(dm);
  bus.emit('state:dms');
}

// Someone was added to a group we are already in: take the new member list (and name) from the server.
export function updateDm(dm) {
  const cur = dm && state.dms.find((d) => d.id === dm.id);
  if (!cur) return upsertDm(dm);
  cur.members = dm.members;
  cur.name = dm.name;
  if (dm.isGroup !== undefined) cur.isGroup = dm.isGroup;
  if (dm.createdBy !== undefined) cur.createdBy = dm.createdBy;
  bus.emit('state:dms');
}

export function removeDm(dmId) {
  state.dms = state.dms.filter((d) => d.id !== dmId);
  bus.emit('state:dms');
}

export function setFriends(friends) {
  state.friends = friends;
  bus.emit('state:friends');
}

const LAST_CHANNEL_KEY = 'meshcrowd:lastChannels';
function readLastChannels() {
  try { return JSON.parse(localStorage.getItem(LAST_CHANNEL_KEY) || '{}'); } catch { return {}; }
}

// The channel a server should open on when it is entered without a specific one: where the user left
// off, if that channel still exists, else the first one.
export function channelToOpen(serverId, channels) {
  const remembered = readLastChannels()[`${state.me?.id || 0}:${serverId}`];
  return channels.find((c) => c.id === remembered) || channels[0] || null;
}

export function setView(view) {
  state.view = view;
  if (view.type === 'server') state.lastServerId = view.serverId;
  if (view.type === 'server' && view.channelId) {
    try {
      const all = readLastChannels();
      all[`${state.me?.id || 0}:${view.serverId}`] = view.channelId;
      localStorage.setItem(LAST_CHANNEL_KEY, JSON.stringify(all));
    } catch { /* storage unavailable: falls back to the first channel */ }
  }
  bus.emit('state:view', view);
}

export function isSelf(userId) {
  return state.me && state.me.id === userId;
}

// Whether the user's notification grid wants a sound for this kind of event in their current status.
// `event` is a grid row (dmMessage, call, friend, ...), see server/lib/notifyGrid.js.
export function shouldPlayNotifySound(event) {
  return gridAllows(state.me, event, 'sound');
}

export function setNotificationPrefs(prefs) {
  state.notificationPrefs = new Map(prefs.map((p) => [`${p.scopeType}:${p.scopeId}`, p.pref]));
  state.notificationMuteUntil = new Map(prefs.filter((p) => p.mutedUntil).map((p) => [`${p.scopeType}:${p.scopeId}`, p.mutedUntil]));
}

export function setNotificationPref(scopeType, scopeId, pref, mutedUntil = null) {
  const key = `${scopeType}:${scopeId}`;
  state.notificationPrefs.set(key, pref);
  if (mutedUntil) state.notificationMuteUntil.set(key, mutedUntil);
  else state.notificationMuteUntil.delete(key);
  bus.emit('state:notificationPrefs', key);
}

// A timed mute that has run out no longer counts.
export function isScopeMuted(scopeType, scopeId) {
  const key = `${scopeType}:${scopeId}`;
  if (state.notificationPrefs.get(key) !== 'mute') return false;
  const until = state.notificationMuteUntil.get(key);
  return !until || Date.parse(until) > Date.now();
}

export function setUserAnnotations(rows) {
  state.userAnnotations = new Map(rows.map((r) => [r.targetId, r]));
}

export function setUserAnnotation(a) {
  if (!a.note && !a.nickname && !a.ignored) state.userAnnotations.delete(a.targetId);
  else state.userAnnotations.set(a.targetId, a);
  bus.emit('state:annotations', a.targetId);
}

export function annotationFor(userId) {
  return state.userAnnotations.get(userId) || null;
}

// What this viewer calls someone: their private nickname if they set one, else the display name.
export function nameFor(user) {
  return annotationFor(user?.id)?.nickname || user?.displayName || '';
}

export function isIgnored(userId) {
  return !!annotationFor(userId)?.ignored;
}

export function setDmPrefs(rows) {
  state.dmPrefs = new Map(rows.map((r) => [r.dmId, r]));
}

export function setDmPref(pref) {
  state.dmPrefs.set(pref.dmId, pref);
  bus.emit('state:dms');
}

export function dmPrefFor(dmId) {
  return state.dmPrefs.get(dmId) || { dmId, pinned: false, favorite: false, hidden: false };
}

export function setBookmarkIds(ids) {
  state.bookmarkIds = new Set(ids);
}

// Mirrors the server-side default in lib/notifications.js: unmuted channels only alert on an
// @mention, DMs alert on everything, until the user overrides it.
export function notificationPrefFor(scopeType, scopeId) {
  const own = state.notificationPrefs.get(`${scopeType}:${scopeId}`);
  if (own === 'mute' && !isScopeMuted(scopeType, scopeId)) return scopeType === 'dm' ? 'all' : 'mentions';
  return own || (scopeType === 'dm' ? 'all' : 'mentions');
}

const DEFAULT_SERVER_PREF = { notifLevel: null, mutedUntil: null, hideMutedChannels: false, showAllChannels: true, allowDms: true };

export function setServerPrefs(rows) {
  state.serverPrefs = new Map(rows.map((r) => [r.serverId, r]));
}

export function serverPrefFor(serverId) {
  return state.serverPrefs.get(serverId) || { ...DEFAULT_SERVER_PREF, serverId };
}

export function setServerPref(pref) {
  state.serverPrefs.set(pref.serverId, pref);
  bus.emit('state:serverPrefs', pref.serverId);
}

export function isServerMuted(serverId) {
  const until = serverPrefFor(serverId).mutedUntil;
  return !!until && Date.parse(until) > Date.now();
}

// Mirrors lib/serverPrefs.js resolveChannelPref so the sidebar can tell which channels are muted.
export function isChannelMuted(serverId, channelId) {
  if (isServerMuted(serverId)) return true;
  const own = state.notificationPrefs.get(`channel:${channelId}`);
  return (own || serverPrefFor(serverId).notifLevel) === 'mute';
}

// A desktop window that was never shown keeps document.hidden false, and an unfocused one may count
// as not looking (Settings > Desktop App). hasFocus covers the window state arriving after the focus event.
export function userIsLooking() {
  return !document.hidden && (document.hasFocus() || (window.dismeshClient?.isUserLooking?.() ?? true));
}

// Unlike setReadState this may move the pointer backwards ("mark as unread from here").
// Unread-thread dot: a thread stops counting once the user's read pointer reaches its newest message.
export function threadUnread(threadId) { return state.threadsUnread.has(threadId); }
// Forum posts are threads too but belong to the forum itself, not to the "threads" list of a text channel.
export function channelHasUnreadThreads(channelId) {
  for (const th of state.threadsUnread.values()) if (th.channelId === channelId && !th.forum) return true;
  return false;
}
export function forumHasUnreadPosts(channelId) {
  for (const th of state.threadsUnread.values()) if (th.channelId === channelId && th.forum) return true;
  return false;
}
// What marks a channel unread everywhere: its own messages, a thread reply or a forum post.
export function channelIsUnread(ch) {
  return isUnread('channel', ch.id, ch.last_message_id) || channelHasUnreadThreads(ch.id) || forumHasUnreadPosts(ch.id);
}
function isForumChannel(channelId) {
  for (const d of state.serverDetail.values()) {
    const ch = d.channels?.find((c) => c.id === channelId);
    if (ch) return ch.type === 'forum';
  }
  return false;
}
function settleThread(scopeType, scopeId, messageId) {
  if (scopeType !== 'thread') return;
  const th = state.threadsUnread.get(scopeId);
  if (th && th.lastId <= messageId && state.threadsUnread.delete(scopeId)) bus.emit('state:threads', scopeId);
}

bus.on('ws:message_create', ({ message, channelId }) => {
  if (message?.scopeType !== 'thread' || !state.me || message.author?.id === state.me.id || !channelId) return;
  if ((state.view.threadId === message.scopeId || state.openForumPostId === message.scopeId) && userIsLooking()) return; // being read right now
  if ((state.readState.get(`thread:${message.scopeId}`) || 0) >= message.id) return;
  state.threadsUnread.set(message.scopeId, { channelId, lastId: message.id, forum: isForumChannel(channelId) });
  bus.emit('state:threads', message.scopeId);
});
bus.on('ws:thread_delete', ({ threadId }) => { if (state.threadsUnread.delete(threadId)) bus.emit('state:threads', threadId); });

export function setReadStateBulk(rows, pinsUnseen = [], threadsUnread = []) {
  state.readState = new Map(rows.map((r) => [`${r.scopeType}:${r.scopeId}`, r.lastReadMessageId]));
  state.pinsUnseen = new Map(pinsUnseen.map((p) => [`${p.scopeType}:${p.scopeId}`, p.latest]));
  state.threadsUnread = new Map(threadsUnread.map((th) => [th.threadId, { channelId: th.channelId, lastId: th.lastMessageId, forum: !!th.forum }]));
  bus.emit('state:pins');
  bus.emit('state:threads');
}

// Per-user "new pin" dot: a pin by someone else newer than the last time this user opened the list.
export function pinUnseen(scopeType, scopeId) {
  return state.pinsUnseen.has(`${scopeType}:${scopeId}`);
}

export function clearPinUnseen(scopeType, scopeId, seenAt) {
  const key = `${scopeType}:${scopeId}`;
  state.pinSeenAt.set(key, seenAt);
  if (state.pinsUnseen.delete(key)) bus.emit('state:pins', key);
}

bus.on('ws:message_update', ({ message }) => {
  if (!message?.pinnedAt || !state.me || message.pinnedBy?.id === state.me.id) return;
  const key = `${message.scopeType}:${message.scopeId}`;
  if (message.pinnedAt <= (state.pinSeenAt.get(key) || '')) return;
  if ((state.pinsUnseen.get(key) || '') >= message.pinnedAt) return;
  state.pinsUnseen.set(key, message.pinnedAt);
  bus.emit('state:pins', key);
});

// Only advances forward — a stale response landing after a newer local mark-as-read must never
// roll the pointer back and make something unread again.
export function setReadState(scopeType, scopeId, messageId) {
  const key = `${scopeType}:${scopeId}`;
  if ((state.readState.get(key) || 0) >= messageId) return;
  state.readState.set(key, messageId);
  settleThread(scopeType, scopeId, messageId);
  bus.emit('state:readState', key);
}

export function isUnread(scopeType, scopeId, lastMessageId) {
  if (!lastMessageId) return false;
  return (state.readState.get(`${scopeType}:${scopeId}`) || 0) < lastMessageId;
}

// A closed conversation is out of the list, so an unread flag on it could never be cleared by
// opening it — it must not count towards any badge.
export function getUnreadDmCount() {
  let count = 0;
  for (const dm of state.dms) {
    if (!dmPrefFor(dm.id).hidden && isUnread('dm', dm.id, dm.lastMessage?.id)) count++;
  }
  return count;
}

// dm_read is broadcast to every member including the reader's own other devices: our own read
// moves our read pointer (clearing the badge there too), anyone else's feeds the "Seen" markers.
export function applyDmRead(dmId, userId, messageId) {
  if (isSelf(userId)) { setReadState('dm', dmId, messageId); return; }
  const dm = state.dms.find((d) => d.id === dmId);
  if (!dm) return;
  dm.readStates = dm.readStates || [];
  const existing = dm.readStates.find((r) => r.userId === userId);
  if (existing) { if (messageId > existing.lastReadMessageId) existing.lastReadMessageId = messageId; }
  else dm.readStates.push({ userId, lastReadMessageId: messageId });
  bus.emit('state:dms');
}

// Feeds the tray/favicon badge (see shell.js pushUnreadBadge). A channel only counts once its
// server's detail has been fetched (the desktop shell fetches them all after start).
export function getGlobalUnreadCount() {
  let count = getUnreadDmCount();
  for (const detail of state.serverDetail.values()) {
    for (const ch of detail.channels) {
      if (channelIsUnread(ch)) count++;
    }
  }
  count += state.friends.pending.filter((f) => f.direction === 'incoming').length;
  return count;
}

export function setVoiceState(patch) {
  Object.assign(state.voice, patch);
  bus.emit('state:voice');
}

export function setServerLayout(layout) {
  state.serverLayout = layout || [];
  bus.emit('state:serverLayout');
}

const ACTIVITY_FEED_CAP = 30;
export function pushActivity(item) {
  state.activityFeed.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, createdAt: new Date().toISOString(), ...item });
  if (state.activityFeed.length > ACTIVITY_FEED_CAP) state.activityFeed.length = ACTIVITY_FEED_CAP;
  bus.emit('state:activity');
}

export function dropActivityForMessage(messageId) {
  const kept = state.activityFeed.filter((a) => a.messageId !== messageId);
  if (kept.length === state.activityFeed.length) return;
  state.activityFeed.splice(0, state.activityFeed.length, ...kept);
  bus.emit('state:activity');
}

export function clearActivity() {
  state.activityFeed.length = 0;
  bus.emit('state:activity');
}

export function setFriendVoice(userId, channel) {
  if (channel) state.friendVoice.set(userId, channel);
  else state.friendVoice.delete(userId);
  bus.emit('state:friendVoice');
}

export function setFriendVoiceBulk(entries) {
  state.friendVoice = new Map(entries.map((e) => [e.userId, e.channel ?? {}]));
  bus.emit('state:friendVoice');
}

export function setServerVoiceBulk(entries) {
  state.serverVoice = new Map(entries.map((e) => [e.userId, e.channelId]));
  bus.emit('state:serverVoice');
}

// Reconciles one channel's participant roster into the flat serverVoice map: anyone previously
// mapped to this channel who isn't in the new list left it; everyone in the new list is in it.
export function applyServerVoiceState(channelId, participantIds) {
  for (const [userId, chId] of state.serverVoice) {
    if (chId === channelId && !participantIds.includes(userId)) state.serverVoice.delete(userId);
  }
  for (const userId of participantIds) state.serverVoice.set(userId, channelId);
  bus.emit('state:serverVoice');
}
