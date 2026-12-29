import { api } from '../../js/api.js';
import { bus } from '../../js/bus.js';
import { ws } from '../../js/ws.js';
import { wirePullRefresh } from '../lib/pullRefresh.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { avatarHtml, escapeHtml, toast } from '../../js/utils.js';
import { state, pinUnseen, channelHasUnreadThreads, setReadState, nameFor, getKnownUser, removeDm, setDms } from '../../js/state.js';
import { PERMISSIONS, has, memberPermissionBits, channelPermissionBits } from '../../js/permissions.js';
import { nav } from '../router.js';
import { ensureServerDetail, detailSettled } from '../data.js';
import { handleError } from '../lib/errors.js';
import { onLongPress } from '../lib/longPress.js';
import { getPref } from '../lib/prefs.js';
import { readMessages, writeMessages, deleteMessages } from '../lib/stateCache.js';
import { androidBridge } from '../lib/androidBridge.js';
import { mergeMessages, applyUpdate, applyDelete, reconcileLatest, dropMatchingPending, windowReachesLatest } from '../lib/messageList.mjs';
import { dmTitle } from '../lib/dmPreview.mjs';
import { messageHtml, pendingHtml, ephemeralHtml } from '../components/messageItem.js';
import { mountComposer } from '../components/composer.js';
import { openMessageSheet } from '../components/messageSheet.js';
import { onPollClick, openPollSheet } from '../components/pollCard.js';
import { onChecklistClick, openChecklistSheet } from '../components/checklistCard.js';
import { openDmPicker, addPeople } from '../../js/dmPicker.js';
import { openDmPruneModal } from '../../js/views/dialogs.js';
import { parsePollArgs, parseChecklistArgs } from '../../js/slashLists.mjs';
import { openEmojiSheet, openStickerSheet, openSoundSheet } from '../components/emojiSheet.js';
import { stickerRef } from '../../js/stickers.mjs';
import { playSoundboardAudio } from '../../js/soundboardPrefs.js';
import { channelFlags } from '../../js/protectionDom.js';
import { channelSeen } from '../../js/channelSeen.js';
import { openImageViewer, openSheet, promptSheet, actionSheet, confirmSheet } from '../components/bottomSheet.js';
import { editPostSheet } from '../components/postSheets.js';
import { canEditPost, canDeletePost } from '../../js/threadPerms.mjs';
import { mentionNamesFor, mentionedUser } from '../../js/mentionNames.mjs';
import { setHtmlKeepingMedia } from '../../js/keepMedia.mjs';
import { MAX_TEXT_FILE_BYTES, textByteLength, textToFile, isMessageTooLong, adoptServerLimit } from '../../js/longText.js';
import { MAX_FILES } from '../../js/uploadGuard.mjs';
import { openProfileSheet } from './profileSheet.js';
import { openScheduleModal } from '../../js/views/scheduled.js';
import { wireVoicePlayers } from '../../js/voiceMessage.js';
import { wireAudioPlayers } from '../../js/audioCard.js';
import { isAgeGateError, renderAgeGate } from '../../js/ageGate.js';
import { EMOJI_SHORTCODES } from '../../js/emojiShortcodes.js';
import { usageOf, parseInvocation, missingRequired } from '../../js/slashCommands.js';
import { builtinSlashCommands, SHRUG } from '../../js/builtinSlash.js';
import { openDmWith } from '../lib/dmOpen.js';
import { copyText } from './serversTab.js';
import { unreadPrefs, firstUnreadIndex, anchorIndex, unreadEligible, unreadCount } from '../../js/unreadLine.mjs';
import { offlineWindows } from '../../js/offlineTracker.js';
import { uploads } from '../../js/uploadTracker.js';
import { emojiFor, emojiForReaction } from '../../js/dmEmoji.mjs';

const MAX_WINDOW = 400;

export function mountChat(el, params) {
  const kind = params.kind;
  const scopeType = kind;
  const scopeId = kind === 'dm' ? params.dmId : kind === 'thread' ? params.threadId : params.channelId;
  const scopeKey = `${scopeType}:${scopeId}`;
  const prefs = unreadPrefs(state.uiPrefs);
  const PAGE = prefs.initialMessages;
  // Read pointer at open time: the "new" line stays while this chat is open, gone on the next open once read.
  let unreadAfterId = kind === 'thread' || prefs.unreadLine === 'off' ? 0 : (state.readState.get(scopeKey) || 0);
  let bannerDismissed = false;
  // Only messages already there when the chat opened can get the line; later arrivals are seen live.
  let unreadUpTo = 0;
  let unreadUpToSet = false;
  let offlineAtOpen = offlineWindows();
  const unreadOk = (m) => unreadEligible({ upToId: unreadUpTo, always: prefs.unreadAlways === 'on', windows: offlineAtOpen })(m);
  // The app's own scrolling must not count as the user reaching the end of the new messages.
  let userScrolled = false;
  let firstLoad = true;
  let messages = [];
  const deleted = new Set(); // ids deleted over the websocket, so a racing create cannot bring them back
  let pending = uploads.forScope(scopeKey);
  let detail = null; let channel = null; let thread = null;
  let canManageChannels = false;
  let canSend = true; let canManage = false; let canEditOthers = !!state.me?.canEditAnyMessage; let canChecklist = false;
  let atStart = false; let isLatest = true; let loadingOlder = false; let destroyed = false; let stickToBottom = true;
  let composer = null; let readTimer = null; let queue = Promise.resolve();
  const typing = new Map();
  const offs = [];
  let botCommands = [];
  let dmEmoji = [];
  const emojiOf = (userId) => (kind === 'dm' ? emojiFor(dmEmoji, userId) : detail?.customEmoji || []);
  const myEmoji = () => emojiOf(state.me.id);
  const ephemerals = [];
  const dm = () => (kind === 'dm' ? state.dms.find((d) => d.id === params.dmId) : null);
  const seen = kind === 'channel' ? channelSeen(params.channelId, () => { if (!messages.length) return; paint({ anchor: true }); if (stickToBottom) msgsEl.scrollTop = msgsEl.scrollHeight; }) : null;

  const scope = {
    list: (q) => (kind === 'dm' ? api.listDmMessages(params.dmId, q)
      : kind === 'thread' ? api.listThreadMessages(params.serverId, params.channelId, params.threadId, q)
        : api.listChannelMessages(params.serverId, params.channelId, q)),
    send: (o) => (kind === 'dm' ? api.sendDmMessage(params.dmId, o)
      : kind === 'thread' ? api.sendThreadMessage(params.serverId, params.channelId, params.threadId, o)
        : api.sendChannelMessage(params.serverId, params.channelId, o)),
  };

  el.innerHTML = `
    <div class="m-header">
      <button class="m-icon-btn" id="m-back" aria-label="${t('m.back')}">${icons.arrowLeft(22)}</button>
      <span class="m-chan-icon" id="m-title-icon"></span>
      <h1 id="m-title"></h1>
      <div id="m-actions" class="m-actions"></div>
    </div>
    <div class="m-chat-body">
      <div class="m-unread-banner" id="m-unread-banner" hidden></div>
      <div class="m-msgs m-scroll" id="m-msgs"></div>
      <button class="m-jump" id="m-jump" hidden aria-label="${t('m.jumpLatest')}">${icons.chevronDown(18)}</button>
    </div>
    <div class="dm-closed-banner" id="m-closed" hidden></div>
    <div class="m-typing" id="m-typing"></div>
    <div class="m-slash" id="m-slash" hidden></div>
    <div id="m-composer-host"></div>`;
  const msgsEl = el.querySelector('#m-msgs');
  wireVoicePlayers(msgsEl);
  wireAudioPlayers(msgsEl, scopeKey, (messageId) => nav.push('chat', { ...params, jumpToMessageId: messageId }));
  if (androidBridge() && getPref('chatStyle', 'plain') === 'bubbles') msgsEl.classList.add('m-bubbles');
  const jumpEl = el.querySelector('#m-jump');
  const unreadBannerEl = el.querySelector('#m-unread-banner');
  el.querySelector('#m-back').addEventListener('click', () => nav.back());

  // The other person closed a 1:1: say so and offer to delete it, as on desktop.
  function paintClosed() {
    const d = dm();
    const box = el.querySelector('#m-closed');
    box.hidden = !(d?.closedBy && !d.isGroup);
    if (box.hidden) return;
    box.innerHTML = `<span>${escapeHtml(t('dmMenu.closedBanner', { name: d.closedBy.displayName }))}</span><button class="btn btn-danger btn-sm">${t('dmMenu.deleteConversation')}</button>`;
    box.querySelector('button').addEventListener('click', async () => {
      try { await api.leaveDm(d.id); removeDm(d.id); nav.back(); } catch (err) { handleError(err); }
    });
  }

  // ---------- context ----------
  function isGroupCreator() { const d = dm(); return kind === 'dm' && !!d?.isGroup && d.createdBy === state.me.id; }

  function applyPermissions() {
    const isOwner = detail.server.owner_id === state.me.id;
    const me = detail.members.find((m) => m.user.id === state.me.id);
    const memberBits = memberPermissionBits(detail.server, detail.roles, me, state.me.id);
    const chBits = channelPermissionBits(channel, detail.roles, me, memberBits, isOwner);
    canSend = has(chBits, PERMISSIONS.SEND_MESSAGES) && !(me?.timeoutUntil && new Date(me.timeoutUntil) > new Date()) && !thread?.archived;
    canManage = has(chBits, PERMISSIONS.MANAGE_MESSAGES);
    canManageChannels = has(chBits, PERMISSIONS.MANAGE_CHANNELS);
    canEditOthers = !!state.me?.canEditAnyMessage || has(chBits, PERMISSIONS.EDIT_MESSAGES);
    canChecklist = channel.type === 'private' || canManage || has(chBits, PERMISSIONS.CREATE_CHECKLISTS);
  }

  async function resolveContext() {
    if (kind === 'dm') {
      // A conversation that started while the app was closed is not in the cached start-up data.
      if (!dm()) setDms((await api.listDms()).dms);
      const d = dm();
      canManage = canEditOthers = isGroupCreator();
      const title = dmTitle(d, nameFor);
      el.querySelector('#m-title').textContent = title;
      paintClosed();
      import('../../js/assetPrecache.mjs').then((m) => m.precacheDm(api, params.dmId));
      api.listDmEmoji(params.dmId).then((r) => { dmEmoji = r.emoji; if (!destroyed && messages.length) paint({ anchor: true }); }).catch(() => {});
      return { placeholder: t('m.composerPhDm', { name: title }) };
    }
    detail = await ensureServerDetail(params.serverId, params.channelId);
    import('../../js/assetPrecache.mjs').then((m) => m.precacheAssets(detail));
    channel = detail.channels.find((c) => c.id === params.channelId);
    applyPermissions();
    if (kind === 'thread') {
      const res = await api.getThread(params.serverId, params.channelId, params.threadId);
      thread = res.thread;
      if (thread.archived) canSend = false;
      el.querySelector('#m-title').textContent = thread.title;
      el.querySelector('#m-title-icon').innerHTML = thread.iconPath
        ? `<img class="m-chan-img" src="${escapeHtml(thread.iconPath)}" alt="">` : avatarHtml(thread.createdBy, 24);
      return { placeholder: t('m.composerPhChannel', { name: thread.title }) };
    }
    el.querySelector('#m-title').textContent = channel.icon_path ? channel.name : `# ${channel.name}`;
    if (channel.icon_path) el.querySelector('#m-title-icon').innerHTML = `<img class="m-chan-img" src="${escapeHtml(channel.icon_path)}" alt="">`;
    return { placeholder: t('m.composerPhChannel', { name: channel.name }) };
  }

  // ---------- rendering ----------
  const protectFlags = () => (kind === 'dm' ? 0 : channelFlags(params.serverId, params.channelId));
  const ctxFor = (prev) => ({ prev, revealed, protectFlags: protectFlags(), meId: state.me.id, detail, emojiOf, reactionEmoji: kind === 'dm' ? (r) => emojiForReaction(dmEmoji, r) : undefined, mentionNames: mentionNamesFor(kind === 'dm' ? { dmMembers: [...(dm()?.members || []), state.me] } : { detail }) });
  function paint({ keepScroll = false, anchor = false } = {}) {
    const before = msgsEl.scrollHeight;
    const top = msgsEl.scrollTop;
    // Trimming the head shifts everything, so pin the first visible message instead of the height delta.
    const viewTop = msgsEl.getBoundingClientRect().top;
    const anchorEl = anchor ? [...msgsEl.querySelectorAll('[data-id]')].find((n) => n.getBoundingClientRect().bottom > viewTop) : null;
    const anchorId = anchorEl?.dataset.id;
    const anchorOffset = anchorEl ? anchorEl.getBoundingClientRect().top - viewTop : 0;
    const dividerAt = firstUnreadIndex(messages, unreadAfterId, (m) => m.author.id === state.me.id, unreadOk);
    setHtmlKeepingMedia(msgsEl, (atStart ? `<div class="m-empty">${t('m.chatStart')}</div>` : '')
      + messages.map((m, i) => (i === dividerAt ? unreadDividerHtml(m) : '') + messageHtml(m, ctxFor(i === dividerAt ? null : messages[i - 1]))).join('')
      + seenHtml()
      + pending.map((p) => pendingHtml(p, state.me)).join('')
      + ephemerals.map(ephemeralHtml).join(''));
    // A video poster changes the element's size without firing any event.
    for (const v of msgsEl.querySelectorAll('video')) resizeWatch?.observe(v);
    if (keepScroll) msgsEl.scrollTop = top + (msgsEl.scrollHeight - before);
    const next = anchorId && [...msgsEl.querySelectorAll('[data-id]')].find((n) => n.dataset.id === anchorId);
    if (next) msgsEl.scrollTop += next.getBoundingClientRect().top - viewTop - anchorOffset;
    paintUnreadBanner();
  }
  const revealed = new Set(); // ignored authors' messages the reader opened
  // "Seen" under a 1:1, reader avatars in a group or channel, like the desktop view.
  function seenHtml() {
    if (seen) return isLatest ? seen.tagHtml(messages, 'm-seen') : '';
    const cur = dm();
    const lastMine = cur && isLatest && [...messages].reverse().find((m) => !m.eventType && m.author.id === state.me.id);
    if (!lastMine) return '';
    const readers = (cur.readStates || []).filter((r) => r.lastReadMessageId >= lastMine.id)
      .map((r) => cur.members.find((u) => u.id === r.userId)).filter(Boolean);
    if (!readers.length) return '';
    if (!cur.isGroup) return `<div class="m-seen">${t('chat.seenTag')}</div>`;
    return `<div class="m-seen">${readers.map((u) => avatarHtml(u, 16)).join('')}<span>${readers.length === 1 ? t('chat.seenBySingle', { name: escapeHtml(readers[0].displayName) }) : t('chat.seenByMultiple', { count: readers.length })}</span></div>`;
  }
  function paintUnreadBanner() {
    const at = bannerDismissed ? -1 : firstUnreadIndex(messages, unreadAfterId, (m) => m.author.id === state.me.id, unreadOk);
    if (at < 0) { unreadBannerEl.hidden = true; return; }
    const count = unreadCount(messages, unreadAfterId, (m) => m.author.id === state.me.id, unreadOk);
    const since = new Date(messages[at].createdAt);
    const sameDay = since.toDateString() === new Date().toDateString();
    const when = since.toLocaleString(undefined, sameDay ? { hour: '2-digit', minute: '2-digit' } : { dateStyle: 'medium', timeStyle: 'short' });
    const label = t('chat.unreadBannerText', { count: !atStart && at === 0 ? `${count}+` : count, since: when });
    unreadBannerEl.hidden = false;
    unreadBannerEl.innerHTML = `<button type="button" class="m-unread-jump">${escapeHtml(label)}</button><button type="button" class="m-unread-read">${icons.check(18)}<span>${escapeHtml(t('chat.markAsRead'))}</span></button>`;
  }
  unreadBannerEl.addEventListener('click', (e) => {
    if (e.target.closest('.m-unread-jump')) {
      follow = null;
      msgsEl.querySelector('.m-unread-divider')?.scrollIntoView({ block: 'start' });
      bannerDismissed = true;
      paintUnreadBanner();
    } else if (e.target.closest('.m-unread-read')) {
      bannerDismissed = true;
      unreadAfterId = 0;
      const last = messages[messages.length - 1];
      if (last) {
        setReadState(scopeType, scopeId, last.id);
        api.markRead(scopeType, scopeId, last.id).catch(() => {});
      }
      paint({ anchor: true });
    }
  });
  function unreadDividerHtml(m) {
    const day = new Date(m.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    return `<div class="m-unread-divider"><span class="m-unread-date">${escapeHtml(day)}</span><span class="m-unread-badge">${escapeHtml(t('chat.newMessagesBadge'))}</span></div>`;
  }
  function scrollToFirstUnread() {
    const at = prefs.unreadJump === 'firstUnread' ? firstUnreadIndex(messages, unreadAfterId, (m) => m.author.id === state.me.id, unreadOk) : -1;
    if (at < 0) return false;
    const anchorAt = anchorIndex(at, prefs.unreadContext);
    const node = anchorAt === at ? msgsEl.querySelector('.m-unread-divider') : msgsEl.querySelector(`[data-id="${messages[anchorAt].id}"]`);
    if (!node) return false;
    userScrolled = false;
    node.scrollIntoView({ block: 'start' });
    follow = null;
    // Short chats can't scroll that far — then the bottom is already in view and counts as read.
    const nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
    stickToBottom = nearBottom && isLatest;
    jumpEl.hidden = stickToBottom;
    return true;
  }
  // Where the view was last sent: 'bottom' or a message id. Images loading after a repaint, and the
  // keyboard dipping on the Send tap (the list resizes), both move the target away, so it is applied
  // again on each of those until the user touches the list.
  let follow = null;
  const scrollBottom = () => { msgsEl.scrollTop = msgsEl.scrollHeight; stickToBottom = true; jumpEl.hidden = true; follow = 'bottom'; };
  for (const ev of ['touchstart', 'wheel']) msgsEl.addEventListener(ev, () => { follow = null; }, { passive: true });
  for (const ev of ['touchmove', 'wheel']) msgsEl.addEventListener(ev, () => { userScrolled = true; }, { passive: true });
  const refollow = () => {
    if (follow === 'bottom') { if (isLatest) scrollBottom(); } else if (follow !== null) msgsEl.querySelector(`[data-id="${follow}"]`)?.scrollIntoView({ block: 'center' });
  };
  msgsEl.addEventListener('load', refollow, true);
  const resizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(refollow) : null;
  resizeWatch?.observe(msgsEl);
  function scrollToMessage(id) {
    const node = msgsEl.querySelector(`[data-id="${id}"]`);
    if (!node) return false;
    node.scrollIntoView({ block: 'center' });
    follow = id;
    node.classList.add('m-flash');
    setTimeout(() => node.classList.remove('m-flash'), 1500);
    return true;
  }

  const cacheKey = () => `${state.me.id}:${scopeKey}`;
  // Last visit's newest messages, drawn before the network answers. A notification links to a message that
  // arrived while the app was closed, newer than the copy; only a link further back waits for the network.
  let paintedFromCache = false;
  async function paintCached() {
    const target = params.jumpToMessageId;
    const cached = await readMessages(cacheKey());
    if (!cached || !cached.length || destroyed || messages.length) return;
    const has = cached.some((m) => m.id === target);
    if (target && !has && target < cached[cached.length - 1].id) return;
    messages = cached;
    paintedFromCache = true;
    paint();
    if (!has || !scrollToMessage(target)) scrollBottom();
  }
  function saveCached() {
    if (!isLatest || !messages.length) return;
    writeMessages(cacheKey(), messages);
  }

  async function loadInitial() {
    if (firstLoad) await paintCached();
    let res;
    try {
      res = await scope.list({ limit: PAGE, around: params.jumpToMessageId });
    } catch (err) {
      if (err && (err.status === 403 || err.status === 404)) { deleteMessages(cacheKey()); if (paintedFromCache) { messages = []; paint(); } }
      throw err;
    }
    // Detail taken from the last visit is still being refreshed: new messages wait for the channel's current
    // protection switches.
    if (kind !== 'dm') await detailSettled(params.serverId);
    if (destroyed) return;
    const list = res.messages;
    // The reader already scrolled the cached copy: keep their place instead of jumping to the newest message when the network answers.
    const keepPlace = paintedFromCache && userScrolled;
    if (paintedFromCache) { messages = []; paintedFromCache = false; }
    if (!unreadUpToSet) { unreadUpTo = list.reduce((mx, m) => Math.max(mx, m.id), 0); unreadUpToSet = true; }
    // Read on another device since this one last heard: not new any more. Only on the first load, later answers
    // also count this chat's own reads.
    if (firstLoad && unreadAfterId && res.lastReadMessageId > unreadAfterId) {
      unreadAfterId = res.lastReadMessageId;
      setReadState(scopeType, scopeId, unreadAfterId);
    }
    isLatest = !params.jumpToMessageId || windowReachesLatest(list, params.jumpToMessageId, PAGE);
    messages = mergeMessages(isLatest ? messages : [], list, deleted);
    atStart = list.length < PAGE && !params.jumpToMessageId;
    paint({ anchor: keepPlace });
    if (keepPlace) {
      follow = null;
      stickToBottom = isLatest && msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
      jumpEl.hidden = stickToBottom;
    } else if (params.jumpToMessageId && scrollToMessage(params.jumpToMessageId)) { stickToBottom = false; jumpEl.hidden = isLatest; }
    else if (firstLoad && !params.jumpToMessageId && scrollToFirstUnread()) { /* positioned at the new-messages line */ }
    else scrollBottom();
    firstLoad = false;
    saveCached();
    bus.emit('m:chatLoaded');
    markReadSoon();
    if (!isLatest) requestAnimationFrame(() => msgsEl.dispatchEvent(new Event('scroll'))); // short window: no scroll will ever fire to pull the next page
  }

  async function loadOlder() {
    if (loadingOlder || atStart || !messages.length) return;
    loadingOlder = true;
    try {
      const res = await scope.list({ before: messages[0].id, limit: PAGE });
      const list = res.messages;
      if (list.length < PAGE) atStart = true;
      messages = mergeMessages(messages, list, deleted);
      if (messages.length > MAX_WINDOW && !pending.length) { messages = messages.slice(0, MAX_WINDOW); isLatest = false; }
      paint({ keepScroll: true });
    } catch (err) { handleError(err, 'm.loadFailed'); } finally { loadingOlder = false; }
  }

  async function loadNewer() {
    if (loadingOlder || isLatest || !messages.length) return;
    loadingOlder = true;
    try {
      const res = await scope.list({ after: messages[messages.length - 1].id, limit: PAGE });
      const list = res.messages;
      if (list.length < PAGE) isLatest = true;
      messages = mergeMessages(messages, list, deleted);
      if (messages.length > MAX_WINDOW) { messages = messages.slice(-MAX_WINDOW); atStart = false; }
      paint({ anchor: true });
      if (isLatest) {
        jumpEl.hidden = true;
        stickToBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
        markReadSoon();
      }
    } catch (err) { handleError(err, 'm.loadFailed'); } finally { loadingOlder = false; }
  }

  function markReadSoon() {
    clearTimeout(readTimer);
    readTimer = setTimeout(() => {
      const last = messages[messages.length - 1];
      if (!last || !stickToBottom || document.hidden) return;
      setReadState(scopeType, scopeId, last.id);
      api.markRead(scopeType, scopeId, last.id).catch(() => {});
    }, 400);
  }

  msgsEl.addEventListener('scroll', () => {
    const nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
    stickToBottom = nearBottom && isLatest;
    jumpEl.hidden = nearBottom && isLatest;
    if (nearBottom) markReadSoon();
    if (userScrolled && nearBottom && isLatest && msgsEl.querySelector('.m-unread-divider')) { bannerDismissed = true; unreadAfterId = 0; paint({ anchor: true }); }
    if (msgsEl.scrollTop < 120) loadOlder();
    else if (nearBottom && !isLatest) loadNewer();
  });
  // A window opened around an old message ("jump to result") is not the latest page: the jump
  // button reloads the real latest messages instead of just scrolling this window.
  jumpEl.addEventListener('click', async () => {
    if (isLatest) return scrollBottom();
    params = { ...params, jumpToMessageId: undefined };
    try { await loadInitial(); } catch (err) { handleError(err, 'm.loadFailed'); }
  });

  // ---------- live ----------
  const belongs = (p) => p.scopeType === scopeType && String(p.scopeId) === String(scopeId);
  // A step that never settles (a request stalled while the app sat in the background) must not hold back every message
  // after it; the chat is quietly refreshed instead, which keeps the scroll position.
  const STALLED = Symbol('stalled');
  const enqueue = (fn, recover = true) => {
    queue = queue.then(() => Promise.race([fn(), new Promise((resolve) => setTimeout(resolve, 20000, STALLED))]))
      .then((r) => { if (r === STALLED && recover && !destroyed) refetchLatest(false); }).catch(() => {});
    return queue;
  };
  if (kind === 'dm') {
    offs.push(bus.on('state:dms', () => {
      if (destroyed) return;
      const was = canManage;
      canManage = canEditOthers = isGroupCreator();
      if (was !== canManage) paintHeaderActions();
      paintClosed();
      paint({ anchor: true });
    }));
    offs.push(bus.on('ws:dm_kicked', ({ dmId }) => { if (dmId === params.dmId) { toast(t('dmMembers.kickedToast')); nav.back(); } }));
  }
  offs.push(bus.on('ws:message_create', ({ message }) => enqueue(async () => {
    if (destroyed || !belongs(message) || messages.some((m) => m.id === message.id)) return;
    if (!isLatest) { jumpEl.hidden = false; return; } // would sit after a gap; the jump button reloads the latest page
    if (deleted.has(message.id)) return;
    pending = dropMatchingPending(pending, message, state.me.id, state.config.maxMessageChars);
    messages = mergeMessages(messages, [message], deleted);
    const jump = stickToBottom || !!composer?.isTyping();
    if (messages.length > MAX_WINDOW && jump) { messages = messages.slice(-MAX_WINDOW); atStart = false; }
    typing.delete(message.author.id);
    paint(); paintTyping();
    if (jump) scrollBottom();
    markReadSoon();
  })));
  offs.push(bus.on('ws:message_update', ({ message }) => enqueue(async () => {
    if (destroyed || !belongs(message)) return;
    const current = messages.find((m) => m.id === message.id);
    if (!current) return;
    const [next] = applyUpdate([current], message);
    const keep = msgsEl.scrollTop;
    const atBottom = isLatest && (stickToBottom || msgsEl.scrollHeight - keep - msgsEl.clientHeight < 80);
    messages = messages.map((m) => (m.id === next.id ? next : m));
    paint();
    // An edit adds the "(edited)" tag and can rewrap the text; at the bottom, stay at the bottom.
    if (atBottom) scrollBottom(); else msgsEl.scrollTop = keep;
  })));
  offs.push(bus.on('ws:ephemeral_message', ({ message: e }) => {
    if (destroyed || kind !== 'channel' || e.scopeType !== 'channel' || e.scopeId !== scopeId) return;
    ephemerals.push(e);
    paint();
    if (stickToBottom) scrollBottom();
  }));
  offs.push(bus.on('ws:message_delete', (p) => enqueue(async () => {
    if (destroyed || !belongs(p)) return;
    deleted.add(p.messageId);
    const keep = msgsEl.scrollTop;
    messages = applyDelete(messages, p.messageId);
    paint(); msgsEl.scrollTop = keep;
  })));
  offs.push(bus.on('ws:typing', (p) => {
    if (!belongs(p) || p.userId === state.me.id) return;
    typing.set(p.userId, Date.now() + 6000);
    paintTyping();
    setTimeout(paintTyping, 6100);
  }));
  offs.push(bus.on('ws:thread_update', (p) => {
    if (kind !== 'thread' || p.thread.id !== params.threadId) return;
    thread = p.thread;
    el.querySelector('#m-title').textContent = thread.title;
  }));
  offs.push(bus.on('ws:thread_delete', ({ threadId }) => { if (kind === 'thread' && threadId === params.threadId) nav.back(); }));
  // Header dots follow the unread-thread / new-pin state live without repainting the whole header.
  const paintHeaderDots = () => {
    el.querySelector('#m-threads')?.classList.toggle('m-pin-dot', channelHasUnreadThreads(params.channelId));
    el.querySelector('#m-info')?.classList.toggle('m-pin-dot', pinUnseen(kind, kind === 'dm' ? params.dmId : kind === 'thread' ? params.threadId : params.channelId));
  };
  offs.push(bus.on('state:threads', paintHeaderDots), bus.on('state:pins', paintHeaderDots));
  let serverRead = 0;
  const refetchLatest = (recover = true) => enqueue(async () => {
    serverRead = 0;
    if (!isLatest) return;
    const res = await scope.list({ limit: PAGE });
    serverRead = res.lastReadMessageId || 0;
    const sig = (list) => list.map((m) => `${m.id}:${m.editedAt || ''}:${(m.content || '').length}:${JSON.stringify(m.reactions || '').length}`).join();
    const before = sig(messages);
    const newest = messages[messages.length - 1]?.id;
    messages = reconcileLatest(messages, res.messages, PAGE);
    for (const id of deleted) messages = applyDelete(messages, id);
    if (sig(messages) === before) return;
    const jump = stickToBottom || (messages[messages.length - 1]?.id > newest && !!composer?.isTyping());
    paint({ anchor: !jump });
    if (jump) scrollBottom();
  }, recover);
  offs.push(bus.on('state:connection', (ok) => { if (ok) refetchLatest(); }));
  // Safety net for a connection that looks alive but has silently stopped delivering: ask again now and then while visible.
  const safetyNet = setInterval(() => { if (!document.hidden && !destroyed) refetchLatest(); }, 60000);
  offs.push(() => clearInterval(safetyNet));
  // A chat left open while the app was in the background gets the line for what arrived meanwhile.
  offs.push(bus.on('m:resume', () => {
    const seen = kind === 'thread' || prefs.unreadLine === 'off' ? 0 : (state.readState.get(scopeKey) || 0);
    refetchLatest();
    enqueue(async () => {
      if (destroyed || !isLatest || !messages.length) return;
      const upToId = messages[messages.length - 1].id;
      const windows = offlineWindows();
      const eligible = unreadEligible({ upToId, always: prefs.unreadAlways === 'on', windows });
      const from = seen && Math.max(seen, serverRead);
      if (firstUnreadIndex(messages, from, (m) => m.author.id === state.me.id, eligible) < 0) {
        // What the line still announced has since been read on another device.
        if (unreadAfterId && serverRead > seen && serverRead > unreadAfterId) { unreadAfterId = serverRead; paint(); }
        return;
      }
      unreadAfterId = from; unreadUpTo = upToId; offlineAtOpen = windows; bannerDismissed = false;
      paint();
      if (!scrollToFirstUnread()) scrollBottom();
      markReadSoon();
    });
  }));
  function paintTyping() {
    const now = Date.now();
    const names = [...typing].filter(([, until]) => until > now).map(([id]) => getKnownUser(id)).filter(Boolean).map((u) => nameFor(u));
    el.querySelector('#m-typing').textContent = names.length === 1 ? t('m.typingOne', { name: names[0] }) : names.length > 1 ? t('m.typingMany') : '';
  }

  // ---------- sending ----------
  async function deliver(p) {
    p.scopeKey = scopeKey;
    uploads.add(p);
    const onProgress = (x) => uploads.progress(p, x);
    try {
      const res = await scope.send({ content: p.text, files: p.files, replyToMessageId: p.replyToMessageId, stickerId: p.sticker?.id, soundId: p.sound?.id, voiceDurationMs: p.voiceDurationMs, onProgress, signal: p.controller.signal });
      uploads.finish(p, { res });
    } catch (err) {
      uploads.finish(p, { err });
    }
  }

  offs.push(bus.on('upload:progress', (p) => {
    if (p.scopeKey !== scopeKey) return;
    const node = msgsEl.querySelector(`[data-pending="${p.key}"]`);
    if (!node) return;
    const bar = node.querySelector('.m-up-bar i');
    if (bar) bar.style.width = `${Math.round(p.progress * 100)}%`;
    const pct = node.querySelector('.m-up-pct');
    if (pct) pct.textContent = `${Math.round(p.progress * 100)}%`;
  }));
  offs.push(bus.on('upload:finished', async (ev) => {
    const { item: p, res, err } = ev;
    if (p.scopeKey !== scopeKey || destroyed) return;
    ev.handled = true;
    if (ev.cancelled) { pending = pending.filter((x) => x.key !== p.key); paint(); return; }
    if (err) {
      if (err.status === 401) { bus.emit('m:unauthorized'); return; }
      if (isMessageTooLong(err) && p.text.length > adoptServerLimit(state.config, err) && composer?.restore && !composer.getText().trim()) {
        // Back into the composer, which then offers the send-as-file path again.
        pending = pending.filter((x) => x.key !== p.key); paint();
        composer.restore({ text: p.text, files: p.files });
        return;
      }
      p.failed = true;
      p.error = (err.status === 400 && err.message) || null;
      paint(); scrollBottom();
      return;
    }
    pending = pending.filter((x) => x.key !== p.key);
    if (!isLatest) { params = { ...params, jumpToMessageId: undefined }; await loadInitial(); return; }
    if (!messages.some((m) => m.id === res.message.id)) messages = mergeMessages(messages, [res.message], deleted);
    paint(); scrollBottom(); markReadSoon();
  }));

  const ctxForSheets = () => ({ customEmoji: myEmoji(), kind, scopeType, scopeId, params, detail, channel, thread, canSend, canManage, canEditOthers, dm: dm(), composer, scrollToMessage, seen });

  async function showEdited(message) {
    if (messages.some((m) => m.id === message.id)) {
      messages = applyUpdate(messages, message);
      paint({ anchor: true });
    } else {
      params = { ...params, jumpToMessageId: message.id };
      try { await loadInitial(); } catch (err) { handleError(err, 'm.loadFailed'); return; }
    }
    scrollToMessage(message.id);
    stickToBottom = isLatest && msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
    jumpEl.hidden = stickToBottom;
  }

  async function boot() {
    let info;
    try { info = await resolveContext(); } catch (err) { handleError(err, 'm.loadFailed'); nav.back(); return; }
    if (destroyed) return;
    const mountOwnComposer = () => mountComposer(el.querySelector('#m-composer-host'), {
      placeholder: info.placeholder, canSend, readOnlyText: thread?.archived ? t('m.threadArchived') : t('m.readOnly'),
      attachEnabled: true,
      onInput: paintHints,
      onEmoji: (insert) => openEmojiSheet(myEmoji(), insert, kind === 'dm' ? t('emojiPicker.serverEmoji') : undefined),
      onSend: async ({ text, files }) => {
        if (!files.length && text.startsWith('/')) {
          const handled = await runSlash(text);
          if (typeof handled === 'string') text = handled;
          else if (handled !== null) return handled;
        }
        if (text.length > (state.config.maxMessageChars || 15000)) {
          if (textByteLength(text) > MAX_TEXT_FILE_BYTES) { toast(t('chat.tooLargeForFile', { kb: Math.round(MAX_TEXT_FILE_BYTES / 1024) }), { type: 'error' }); return false; }
          if (files.length >= MAX_FILES) { toast(t('chat.maxFilesToast'), { type: 'error' }); return false; }
          const name = await promptSheet({ title: t('chat.longAsFileTitle'), placeholder: t('chat.longAsFilePlaceholder'), okLabel: t('chat.longAsFileConfirm'), allowEmpty: true });
          if (name === null) return false;
          files = [...files, textToFile(text, name)];
          text = '';
        }
        const p = { key: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, text, files, replyToMessageId: composer.getReply()?.id };
        pending.push(p); paint(); scrollBottom();
        deliver(p);
        return true;
      },
      onEdit: async (msg, text) => {
        let res;
        try { res = await api.editMessage(msg.id, text); } catch (err) { handleError(err); return false; }
        await showEdited(res.message);
        return true;
      },
      onVoice: async ({ file, durationMs, replyToMessageId }) => {
        const p = { key: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, text: '', files: [file], voiceDurationMs: durationMs, replyToMessageId };
        pending.push(p); paint(); scrollBottom();
        deliver(p);
      },
      onTyping: () => ws.sendTyping(scopeType, scopeId),
      onSchedule: ({ text, replyToMessageId, onScheduled }) => openScheduleModal({ scope: { scopeType, scopeId }, content: text, replyToMessageId, onScheduled }),
      onPoll: () => openPollSheet(ctxForSheets()),
      onChecklist: kind === 'dm' || canChecklist ? () => openChecklistSheet(ctxForSheets()) : undefined,
      onSound: kind !== 'dm' && !params.serverId ? undefined : async () => {
        const sound = await openSoundSheet(ctxForSheets());
        if (!sound) return;
        if (state.voice.channelId && state.voice.serverId === params.serverId) { ws.send({ type: 'voice_soundboard_play', channelId: state.voice.channelId, soundId: sound.id }); return; }
        composer.focus();
        const p = { key: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, text: '', files: [], sound };
        pending.push(p); paint(); scrollBottom();
        deliver(p);
      },
      onSticker: async () => {
        const sticker = await openStickerSheet(ctxForSheets());
        if (!sticker) return;
        composer.focus();
        const p = { key: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, text: '', files: [], sticker: stickerRef(sticker) };
        pending.push(p); paint(); scrollBottom();
        deliver(p);
      },
    });
    composer = mountOwnComposer();
    if (kind !== 'dm') {
      offs.push(bus.on('state:serverDetail', (serverId) => {
        if (destroyed || serverId !== params.serverId) return;
        const next = state.serverDetail.get(serverId);
        const nextChannel = next?.channels.find((c) => c.id === params.channelId);
        if (!nextChannel) return;
        const could = canSend;
        detail = next; channel = nextChannel;
        applyPermissions();
        if (could === canSend) return;
        composer.destroy();
        composer = mountOwnComposer();
        syncToolButtons(el.querySelector('#m-composer-host'));
      }));
    }
    paintHeaderActions();
    await loadGated();
    if (kind === 'channel') api.listServerCommands(params.serverId).then((r) => { botCommands = r.commands || []; }).catch(() => {});
  }

  // Sticker/sound buttons are pointless on a server with none; hide them once the server detail is known.
  async function syncToolButtons(host) {
    const show = (sel, on) => { const b = host.querySelector(sel); if (b) b.style.display = on ? '' : 'none'; };
    if (kind !== 'dm') { show('#c-sound', !!detail?.sounds?.length); show('#c-sticker', !!detail?.stickers?.length); return; }
    try { show('#c-sound', !!(await api.listAvailableSounds()).sounds?.length); } catch { /* keep visible */ }
    try { show('#c-sticker', !!(await api.listAvailableStickers()).stickers?.length); } catch { /* keep visible */ }
  }

  async function loadGated() {
    const host = el.querySelector('#m-composer-host');
    try { await loadInitial(); host.hidden = false; syncToolButtons(host); } catch (err) {
      // Gone or no longer allowed; a copy from the last visit may have opened the screen.
      if (!isAgeGateError(err) && (err?.status === 403 || err?.status === 404)) { handleError(err, 'm.loadFailed'); nav.back(); return; }
      if (!isAgeGateError(err)) throw err;
      host.hidden = true;
      renderAgeGate(msgsEl, { channelName: channel?.name, onConfirmed: () => { msgsEl.innerHTML = ''; loadGated().catch((e) => handleError(e, 'm.loadFailed')); }, onLeave: () => nav.back() });
    }
  }

  // ---------- bot slash commands ----------
  const slashEl = el.querySelector('#m-slash');
  const botCommandsByName = () => {
    const counts = new Map();
    for (const c of botCommands) counts.set(c.name, (counts.get(c.name) || 0) + 1);
    return botCommands.map((c) => ({ ...c, typed: counts.get(c.name) > 1 ? `${c.name}@${c.botUsername}` : c.name }));
  };
  // ":smi" at the end of the draft suggests custom and shortcode emoji, like the desktop composer popup.
  function emojiCandidates(q) {
    const out = [];
    const taken = new Set();
    for (const e of myEmoji()) {
      taken.add(e.name.toLowerCase());
      out.push({ label: e.name, image: e.image_path, insert: `:${e.name}:` });
    }
    for (const [name, glyph] of Object.entries(EMOJI_SHORTCODES)) if (!taken.has(name)) out.push({ label: name, glyph, insert: glyph });
    const l = (c) => c.label.toLowerCase();
    return [...out.filter((c) => l(c).startsWith(q)), ...out.filter((c) => !l(c).startsWith(q) && l(c).includes(q))].slice(0, 10);
  }
  function paintHints(value) {
    const em = /(?:^|\s):([a-zA-Z0-9_]{2,})$/.exec(value || '');
    if (em) {
      const list = emojiCandidates(em[1].toLowerCase());
      slashEl.hidden = !list.length;
      slashEl.innerHTML = list.map((c) => `<button type="button" class="m-slash-item m-emoji-cand" data-emoji="${escapeAttr(c.insert)}">${c.image ? `<img class="custom-emoji" src="${escapeAttr(c.image)}" alt="">` : c.glyph}<span>${escapeAttr(c.label)}</span></button>`).join('');
      return;
    }
    const names = nameCandidates(value || '');
    if (names.length) {
      slashEl.hidden = false;
      slashEl.innerHTML = names.map((c) => `<button type="button" class="m-slash-item" data-name="${escapeAttr(c.insert)}"><b>${escapeAttr(c.insert)}</b><span>${escapeAttr(c.sub)}</span></button>`).join('');
      slashEl.scrollLeft = 0;
      return;
    }
    paintSlash(value);
  }
  // Same triggers and order as the desktop composer popup.
  function nameCandidates(value) {
    const at = /(?:^|\s)@([a-zA-Z0-9_.]{0,32})$/.exec(value);
    const hash = kind !== 'dm' && /(?:^|\s)#([a-zA-Z0-9_-]{0,80})$/.exec(value);
    let all = [];
    if (at && kind === 'dm') all = (dm()?.members || []).map((u) => ({ insert: `@${u.username}`, sub: u.displayName }));
    else if (at) all = [
      { insert: '@everyone', sub: t('chat.notifyEveryoneSub') },
      { insert: '@here', sub: t('chat.notifyHereSub') },
      ...(detail?.roles || []).filter((r) => r.name && !r.is_default && !/\s/.test(r.name)).map((r) => ({ insert: `@${r.name}`, sub: t('chat.roleSub') })),
      ...(detail?.members || []).map((m) => ({ insert: `@${m.user.username}`, sub: m.user.displayName })),
    ];
    else if (hash) all = (detail?.channels || []).map((c) => ({ insert: `#${c.name}`, sub: c.type }));
    const q = (at || hash)?.[1]?.toLowerCase();
    // Display names are searched too: people type those, but only the username notifies.
    return all.filter((c) => c.insert.slice(1).toLowerCase().startsWith(q) || (at && c.sub.toLowerCase().startsWith(q))).slice(0, 10);
  }
  // Built-ins first; a bot command sharing a built-in's name is hidden, like the desktop picker.
  function slashCandidates() {
    const builtIn = builtinSlashCommands(!!state.me?.isSiteAdmin).map((c) => ({ typed: c.name, usage: c.usage, description: c.description }));
    if (kind !== 'channel') return builtIn;
    const taken = new Set(builtIn.map((c) => c.typed));
    const bots = botCommandsByName().filter((c) => !taken.has(c.typed)).map((c) => ({ typed: c.typed, usage: usageOf(c), description: c.description || c.botName }));
    return [...builtIn, ...bots];
  }
  function paintSlash(value) {
    const m = /^\/([a-zA-Z0-9_@.-]*)$/.exec(value || '');
    const list = m ? slashCandidates().filter((c) => c.typed.startsWith(m[1].toLowerCase())) : [];
    slashEl.hidden = !list.length;
    slashEl.innerHTML = list.map((c) => `<button type="button" class="m-slash-item" data-slash="${escapeAttr(c.typed)}"><b>${escapeAttr(c.usage)}</b><span>${escapeAttr(c.description)}</span></button>`).join('');
    slashEl.scrollLeft = 0;
  }
  const escapeAttr = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  slashEl.addEventListener('click', (e) => {
    const em = e.target.closest('[data-emoji]');
    if (em && composer) {
      const cur = composer.getText();
      composer.setText(cur.replace(/:[a-zA-Z0-9_]{2,}$/, em.dataset.emoji) + ' ');
      return;
    }
    const name = e.target.closest('[data-name]');
    if (name && composer) {
      composer.setText(`${composer.getText().replace(/[@#][^\s@#]*$/, '')}${name.dataset.name} `);
      return;
    }
    const b = e.target.closest('[data-slash]');
    if (b && composer) composer.setText(`/${b.dataset.slash} `);
  });
  async function runBuiltinSlash(cmd, rest) {
    const serverScoped = kind !== 'dm';
    switch (cmd) {
      case 'poll': case 'checklist': {
        const isPoll = cmd === 'poll';
        const parsed = isPoll ? parsePollArgs(rest) : parseChecklistArgs(rest);
        if (!parsed.ok) { toast(t('chat.slashListUsageError', { usage: t(isPoll ? 'chat.pollSlashUsage' : 'chat.checklistSlashUsage') }), { type: 'error' }); return false; }
        try {
          if (isPoll) await api.createPoll({ scopeType, scopeId, question: parsed.question, options: parsed.options, multiSelect: parsed.multiSelect });
          else await api.createChecklist({ scopeType, scopeId, title: parsed.title, items: parsed.items });
        } catch (err) { handleError(err, isPoll ? 'chat.couldNotCreatePollError' : 'checklist.couldNotSave'); return false; }
        return true;
      }
      case 'afk':
        try {
          await api.setStatus({ status: 'idle', customStatusText: rest || 'AFK' });
          state.me.status = 'idle';
          state.me.customStatusText = rest || 'AFK';
          bus.emit('state:me');
          toast(rest ? t('chat.nowAfkWithMessage', { message: rest }) : t('chat.nowAfk'));
        } catch (err) { handleError(err, 'chat.couldNotSetAfkError'); }
        return true;
      case 'help':
        openSheet({
          title: t('chat.commandsShortcutsTitle'),
          html: `<div class="m-help-cmds">${builtinSlashCommands().map((c) => `<div class="m-help-cmd"><b>${escapeAttr(c.usage)}</b><span>${escapeAttr(c.description)}</span></div>`).join('')}</div>`,
        });
        return true;
      case 'invite': {
        if (!serverScoped) { toast(t('chat.inviteOnlyInChannelError')); return true; }
        const code = detail?.server?.invite_code;
        if (!code) { toast(t('chat.couldNotOpenInviteError'), { type: 'error' }); return true; }
        await copyText(code); toast(t('m.copied'));
        return true;
      }
      case 'ping': {
        const start = performance.now();
        try { await api.config(); } catch (err) { handleError(err, 'chat.pingFailedError'); return true; }
        return t('chat.pongMessage', { ms: Math.round(performance.now() - start) });
      }
      case 'dm': case 'msg': {
        const sp = rest.indexOf(' ');
        const username = (sp === -1 ? rest : rest.slice(0, sp)).replace(/^@/, '');
        const initial = sp === -1 ? '' : rest.slice(sp + 1).trim();
        if (!username) { toast(t('chat.dmUsageError', { cmd: `/${cmd}` }), { type: 'error' }); return true; }
        try {
          const { users } = await api.searchUsers(username);
          const target = users.find((u) => u.username.toLowerCase() === username.toLowerCase()) || (users.length === 1 ? users[0] : null);
          if (!target) { toast(t('chat.noUserFoundError', { username }), { type: 'error' }); return true; }
          if (initial) { const { dmId } = await api.openDm(target.id); await api.sendDmMessage(dmId, { content: initial }); }
          await openDmWith(target.id);
        } catch (err) { handleError(err, 'chat.couldNotStartDmError'); }
        return true;
      }
      case 'thread':
        if (kind !== 'channel') { toast(t('chat.threadOnlyInChannelError')); return true; }
        if (!rest) { toast(t('chat.threadUsageError'), { type: 'error' }); return true; }
        try {
          const res = await api.createThread(params.serverId, params.channelId, { title: rest.slice(0, 100), content: t('chat.threadStartedTemplate', { text: rest }) });
          nav.push('chat', { kind: 'thread', serverId: params.serverId, channelId: params.channelId, threadId: res.thread.id });
        } catch (err) { handleError(err, 'chat.couldNotCreateThreadError'); }
        return true;
      case 'nick':
        if (!serverScoped) { toast(t('chat.nickOnlyInChannelError')); return true; }
        try {
          await api.setNickname(params.serverId, state.me.id, rest || null);
          toast(rest ? t('chat.nicknameSetToast', { name: rest }) : t('chat.nicknameClearedToast'));
        } catch (err) { handleError(err, 'chat.couldNotChangeNicknameError'); }
        return true;
      case 'topic':
        if (kind !== 'channel') { toast(t('chat.topicOnlyInChannelError')); return true; }
        try {
          await api.updateChannel(params.serverId, params.channelId, { topic: rest });
          toast(rest ? t('chat.topicUpdatedToast') : t('chat.topicClearedToast'));
        } catch (err) { handleError(err, 'chat.couldNotChangeTopicError'); }
        return true;
      case 'wipe': {
        if (kind !== 'channel') { toast(t('chat.wipeOnlyInChannelError'), { type: 'error' }); return true; }
        const count = Number(rest);
        if (!Number.isInteger(count) || count < 1) { toast(t('chat.wipeUsageError'), { type: 'error' }); return true; }
        try { const res = await api.wipeMessages(params.serverId, params.channelId, count); toast(t('chat.wipeDoneToast', { count: res.deleted })); }
        catch (err) { handleError(err, 'chat.wipeFailedError'); }
        return true;
      }
      case 'me': return rest ? `*${rest}*` : true;
      case 'spoiler': return rest ? `||${rest}||` : true;
      case 'shrug': return rest ? `${rest} ${SHRUG}` : SHRUG;
      case 'tableflip': return rest ? `${rest} (╯°□°)╯︵ ┻━┻` : '(╯°□°)╯︵ ┻━┻';
      case 'unflip': return rest ? `${rest} ┬─┬ ノ( ゜-゜ノ)` : '┬─┬ ノ( ゜-゜ノ)';
      default: return null;
    }
  }
  // null = not a command, send it as a normal message; true/false = handled (false keeps the text);
  // a string = the built-in rewrote the draft into the message to send instead.
  async function runSlash(text) {
    const sp = text.indexOf(' ');
    const typed = (sp === -1 ? text.slice(1) : text.slice(1, sp)).toLowerCase();
    const builtin = await runBuiltinSlash(typed, sp === -1 ? '' : text.slice(sp + 1).trim());
    if (builtin !== null) return builtin;
    if (kind !== 'channel') return null;
    const def = botCommandsByName().find((c) => c.typed === typed);
    if (!def) return null;
    const options = parseInvocation(def, sp === -1 ? '' : text.slice(sp + 1));
    const missing = missingRequired(def, options);
    if (missing) { toast(t('slash.missingOption', { name: missing, usage: usageOf(def) }), { type: 'error' }); return false; }
    try { await api.invokeCommand(params.serverId, { channelId: params.channelId, botId: def.botId, command: def.name, options }); slashEl.hidden = true; return true; }
    catch (err) { handleError(err, 'slash.invokeFailed'); return false; }
  }

  function paintHeaderActions() {
    const box = el.querySelector('#m-actions');
    box.innerHTML = `<button class="m-icon-btn" id="m-search" aria-label="${t('m.searchAction')}">${icons.search(20)}</button>`
      + (kind === 'dm' ? `<button class="m-icon-btn" id="m-call" aria-label="${t('m.callAction')}">${icons.phone(20)}</button>` : '')
      + (kind === 'dm' && dm() && !dm().closedBy ? `<button class="m-icon-btn" id="m-add-people" aria-label="${t('dmPicker.addTitle')}">${icons.userPlus(20)}</button>` : '')
      + (isGroupCreator() ? `<button class="m-icon-btn" id="m-dm-members" aria-label="${t('dmMembers.title')}">${icons.gear(20)}</button>` : '')
      + (kind === 'channel' ? `<button class="m-icon-btn${channelHasUnreadThreads(params.channelId) ? ' m-pin-dot' : ''}" id="m-threads" aria-label="${t('m.threads')}">${icons.messageSquare(20)}</button>` : '')
      + (kind === 'thread' && thread && (canEditPost(thread, state.me, { canEditOthers }) || canDeletePost(thread, state.me, { canManage }) || canEditIcon()) ? `<button class="m-icon-btn" id="m-post-menu" aria-label="${t('forum.postActions')}">${icons.more(20)}</button>` : '')
      + `<button class="m-icon-btn${pinUnseen(kind, kind === 'dm' ? params.dmId : kind === 'thread' ? params.threadId : params.channelId) ? ' m-pin-dot' : ''}" id="m-info" aria-label="${t('m.infoMembers')}">${icons.users(20)}</button>`;
    box.querySelector('#m-call')?.addEventListener('click', () => nav.push('voice', { kind: 'dm', dmId: params.dmId }));
    box.querySelector('#m-add-people')?.addEventListener('click', () => {
      const cur = dm();
      openDmPicker({
        openPanel: openSheet, title: t('dmPicker.addTitle'), confirmLabel: t('dmPicker.addButton'), askName: !cur.isGroup,
        exclude: new Set([state.me.id, ...cur.members.map((u) => u.id)]),
        onConfirm: async (userIds, name) => {
          const id = await addPeople(cur.id, userIds, name);
          if (id !== cur.id) nav.replace('chat', { kind: 'dm', dmId: id });
        },
      });
    });
    box.querySelector('#m-dm-members')?.addEventListener('click', async () => {
      const cur = dm();
      const id = await actionSheet({ title: t('dmMembers.title'), items: [
        ...cur.members.map((u) => ({ id: String(u.id), icon: icons.x(20), label: `${t('dmMembers.removeButton')}: ${nameFor(u)}`, danger: true })),
        { id: 'prune', icon: icons.trash(20), label: t('shell.pruneGroupHistoryTitle'), danger: true },
      ] });
      if (id === 'prune') return openDmPruneModal(cur);
      const target = id && cur.members.find((u) => String(u.id) === id);
      if (!target || !(await confirmSheet(t('m.removeMemberConfirm', { name: nameFor(target) }), { okLabel: t('dmMembers.removeButton') }))) return;
      try {
        const res = await api.kickDmMember(cur.id, target.id);
        if (res.reverted) nav.replace('chat', { kind: 'dm', dmId: cur.id });
      } catch (err) { handleError(err, 'dmMembers.removeError'); }
    });
    box.querySelector('#m-search').addEventListener('click', () => nav.push('search', { serverId: params.serverId, channelId: params.channelId, dmId: params.dmId }));
    box.querySelector('#m-post-menu')?.addEventListener('click', openPostMenu);
    box.querySelector('#m-threads')?.addEventListener('click', () => nav.push('threads', { serverId: params.serverId, channelId: params.channelId }));
    box.querySelector('#m-info').addEventListener('click', () => nav.push('info', { kind, serverId: params.serverId, channelId: params.channelId, dmId: params.dmId, threadId: params.threadId }));
  }

  // Same rule as the desktop thread header.
  const canEditIcon = () => thread.createdBy.id === state.me.id || canManageChannels;
  function pickThreadIcon() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp' });
    input.addEventListener('change', async () => {
      if (!input.files[0]) return;
      try {
        thread = (await api.uploadThreadIcon(params.serverId, params.channelId, params.threadId, input.files[0])).thread;
        el.querySelector('#m-title-icon').innerHTML = `<img class="m-chan-img" src="${escapeHtml(thread.iconPath)}" alt="">`;
      } catch (err) { handleError(err); }
    });
    input.click();
  }

  async function openPostMenu() {
    const id = await actionSheet({ items: [
      canEditIcon() && { id: 'icon', icon: icons.image(20), label: t('shell.threadIconTitle') },
      canEditPost(thread, state.me, { canEditOthers }) && { id: 'edit', icon: icons.edit(20), label: t('forum.editPost') },
      canDeletePost(thread, state.me, { canManage }) && { id: 'delete', icon: icons.trash(20), label: t('forum.deletePost'), danger: true },
    ].filter(Boolean) });
    if (id === 'icon') pickThreadIcon();
    else if (id === 'edit') editPostSheet(params.serverId, params.channelId, params.threadId);
    else if (id === 'delete' && await confirmSheet(t('forum.deleteConfirm', { title: thread.title }))) {
      try { await api.deleteThread(params.serverId, params.channelId, params.threadId); } catch (err) { handleError(err, 'forum.deleteError'); }
    }
  }

  // ---------- interaction ----------
  const findMsg = (node) => messages.find((m) => m.id === Number(node.closest('[data-id]')?.dataset.id));
  msgsEl.addEventListener('click', async (e) => {
    const soundBtn = e.target.closest('[data-sound-src]');
    if (soundBtn) return void playSoundboardAudio(soundBtn.dataset.soundSrc);
    const spoiler = e.target.closest('.md-spoiler:not(.revealed)');
    if (spoiler) return void spoiler.classList.add('revealed');
    const stub = e.target.closest('[data-reveal]');
    if (stub) { revealed.add(Number(stub.dataset.reveal)); paint({ anchor: true }); return; }
    const fwd = e.target.closest('[data-fwd]');
    if (fwd) {
      const m = findMsg(fwd);
      const o = m.forwardedFrom.origin;
      const jumpToMessageId = m.forwardedFrom.id;
      if (!o) { scrollToMessage(jumpToMessageId); return; }
      const here = o.scopeType === 'dm' ? o.dmId === params.dmId : kind === 'thread' ? o.threadId === params.threadId : kind === 'channel' && !o.threadId && o.channelId === params.channelId;
      if (here && scrollToMessage(jumpToMessageId)) return;
      if (o.scopeType === 'dm') return nav.push('chat', { kind: 'dm', dmId: o.dmId, jumpToMessageId });
      return nav.push('chat', { kind: o.threadId ? 'thread' : 'channel', serverId: o.serverId, channelId: o.channelId, threadId: o.threadId, jumpToMessageId });
    }
    const img = e.target.closest('[data-viewer]');
    if (img) return openImageViewer(img.dataset.viewer, img.getAttribute('alt') || '', protectFlags());
    const goto = e.target.closest('[data-goto]');
    if (goto) { const id = Number(goto.dataset.goto); if (!scrollToMessage(id)) { params = { ...params, jumpToMessageId: id }; await loadInitial(); } return; }
    const ref = e.target.closest('.channel-ref[data-channel-id]');
    if (ref) {
      const c = state.serverDetail.get(params.serverId)?.channels.find((x) => x.id === Number(ref.dataset.channelId));
      if (!c) return;
      if (c.type === 'voice' || c.type === 'stage') return nav.push('voice', { kind: 'channel', serverId: params.serverId, channelId: c.id });
      if (c.type === 'forum') return nav.push('forum', { serverId: params.serverId, channelId: c.id });
      return nav.push('chat', { kind: 'channel', serverId: params.serverId, channelId: c.id });
    }
    const mention = e.target.closest('.mention[data-mention]');
    if (mention) {
      const u = mentionedUser(mention.textContent, kind === 'dm' ? { dmMembers: [...(dm()?.members || []), state.me] } : { detail });
      if (u) openProfileSheet(u.id, { serverId: params.serverId });
      return;
    }
    const user = e.target.closest('[data-user]');
    if (user) return openProfileSheet(Number(user.dataset.user), { serverId: params.serverId });
    const eph = e.target.closest('[data-eph-dismiss]');
    if (eph) { e.preventDefault(); const at = ephemerals.findIndex((x) => x.id === eph.dataset.ephDismiss); if (at !== -1) { ephemerals.splice(at, 1); paint(); } return; }
    const retry = e.target.closest('[data-retry]');
    if (retry) { const p = pending.find((x) => x.key === retry.dataset.retry); if (p) { p.failed = false; p.progress = 0; paint(); deliver(p); } return; }
    const abort = e.target.closest('[data-abort]');
    if (abort) { uploads.abort(abort.dataset.abort); return; }
    const cancel = e.target.closest('[data-cancel]');
    if (cancel) { uploads.remove(cancel.dataset.cancel); pending = pending.filter((x) => x.key !== cancel.dataset.cancel); paint(); return; }
    const react = e.target.closest('[data-react]');
    const msg = findMsg(e.target);
    if (react && msg) {
      const mine = msg.reactions.find((r) => r.emoji === react.dataset.react)?.userIds.includes(state.me.id);
      try { await (mine ? api.removeReaction(msg.id, react.dataset.react) : api.addReaction(msg.id, react.dataset.react)); } catch (err) { handleError(err); }
      return;
    }
    if (msg && !onChecklistClick(e.target, msg, ctxForSheets())) onPollClick(e.target, msg);
  });
  msgsEl.addEventListener('click', (e) => {
    const tag = e.target.closest('[data-seen]');
    if (tag) seen.open(messages.find((m) => String(m.id) === tag.dataset.seen));
  });
  onLongPress(msgsEl, '.m-msg[data-id]', (node) => { const msg = findMsg(node); if (msg) openMessageSheet(msg, ctxForSheets()); });
  onLongPress(msgsEl, '.m-event[data-id]', async (node) => {
    const msg = findMsg(node);
    if (!msg?.eventType || kind !== 'channel' || !canManage) return;
    if (!(await actionSheet({ items: [{ id: 'delete', icon: icons.trash(20), label: t('serverLog.deleteEntryTitle'), danger: true }] }))) return;
    try { await api.deleteMessage(msg.id); } catch (err) { handleError(err); }
  });
  wirePullRefresh(msgsEl, refetchLatest, { enabled: () => isLatest });
  let swipe = null;
  msgsEl.addEventListener('touchstart', (e) => { const n = e.target.closest('.m-msg[data-id]'); swipe = n ? { n, x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  msgsEl.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const dx = e.changedTouches[0].clientX - swipe.x;
    const dy = Math.abs(e.changedTouches[0].clientY - swipe.y);
    const msg = findMsg(swipe.n);
    swipe = null;
    if (msg && dx < -70 && dy < 30 && canSend) composer.setReply(msg);
  }, { passive: true });

  // The Android app is told which conversation is on screen: only that one stays silent.
  const setOpen = (open) => {
    if (open) state.mOpenScope = scopeKey;
    else if (state.mOpenScope === scopeKey) state.mOpenScope = null;
    androidBridge()?.setOpenScope?.(state.mOpenScope || '');
  };
  setOpen(true);
  boot();
  return {
    destroy() { destroyed = true; resizeWatch?.disconnect(); saveCached(); clearTimeout(readTimer); offs.forEach((off) => off()); seen?.destroy(); setOpen(false); },
    onShow() { setOpen(true); markReadSoon(); },
    onHide() { setOpen(false); },
  };
}
