import { api } from '../js/api.js';
import { bus } from '../js/bus.js';
import { setMe, state, setServers, removeServer, setReadState } from '../js/state.js';
import { initI18n, applyStaticI18n, t } from '../js/i18n.js';
import '../js/animatedImages.js';
import '../js/autoRefocus.js';
import { startAutoAway } from '../js/autoAway.js';
import { renderAuth } from '../js/views/auth.js';
import { loadAll, fetchAll, applyAll, wireRealtime } from './data.js';
import { readSnapshot, writeSnapshot, clearSnapshot } from './lib/stateCache.js';
import { initRouter, nav } from './router.js';
import { parseDeepLink } from './lib/deepLink.mjs';
import { parseInviteHash } from '../js/inviteHash.mjs';
import { peekInvite, redeemInviteCode } from '../js/inviteLink.js';
import { confirmSheet, closeTopSheet } from './components/bottomSheet.js';
import { setMenuPresenter } from '../js/views/modal.js';
import { presentMenu } from './lib/menuSheet.js';
import { ensureServerDetail } from './data.js';
import { openProfileSheet } from './views/profileSheet.js';
import { toast } from '../js/utils.js';
import { installKeyboardSupport } from './lib/keyboard.js';
import { mountCallBar } from './components/callBar.js';
import { initShare } from './components/sharePicker.js';
import { initCallSession } from './lib/callSession.js';
import { getPref, setPref } from './lib/prefs.js';
import { resolveStartView, restorablePlace, canRestore } from './lib/startPlace.mjs';
import { withReadPointers } from './lib/snapshotReads.mjs';
import { installReauthGate } from './lib/reauth.js';
import { androidBridge } from './lib/androidBridge.js';
import './views/index.js';

const root = document.getElementById('app');

// Runs once the lists are loaded, so there is a session to register with.
function rememberServerName() {
  androidBridge()?.pushSync();
  const name = (state.servers.find((s) => s.kind === 'site') || {}).name;
  if (!name) return;
  try { localStorage.setItem('mc_server_name', name); } catch { /* storage unavailable */ }
  try { window.MeshCrowdAndroid?.setServerName?.(name); } catch { /* not in the app */ }
}

let saved = null;
const readHere = new Map();

function saveSnapshot(user, data) {
  if (!user || !data) return;
  saved = { user, data: withReadPointers(data, readHere), savedAt: Date.now() };
  writeSnapshot(saved);
}

// The next launch draws from the snapshot before the server answers: without the pointers read since it
// was taken, messages already read would get the "new" line again.
// Written at most once a second (a busy open chat reads constantly), and at once when the app is left.
let readWrite = null;
function flushReads() {
  if (!readWrite) return;
  clearTimeout(readWrite);
  readWrite = null;
  if (saved) saveSnapshot(saved.user, saved.data);
}
bus.on('state:readState', (key) => {
  readHere.set(key, state.readState.get(key));
  readWrite ||= setTimeout(flushReads, 1000);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) flushReads(); });
addEventListener('pagehide', flushReads);

// After the cached screen is up: confirm the session and swap in fresh data. Going offline keeps the
// cached view; a dead session clears it and returns to sign-in.
async function revalidate(mePromise, dataPromise) {
  try {
    const { user } = await mePromise;
    setMe(user);
    const data = await dataPromise;
    applyAll(data);
    // The answer may predate reads made while it was under way.
    for (const [key, id] of readHere) { const [type, scopeId] = key.split(':'); setReadState(type, Number(scopeId), id); }
    rememberServerName();
    saveSnapshot(user, data);
  } catch (err) {
    if (err && err.status === 401) bus.emit('m:unauthorized');
  }
}

async function boot() {
  installKeyboardSupport();
  installReauthGate();
  const snapshot = await readSnapshot();
  // Session check and the lists go out together; a signed-out visitor just gets two 401s that are ignored here.
  let mePromise;
  let dataPromise;
  const requestStartData = () => {
    mePromise = api.me();
    dataPromise = fetchAll();
    mePromise.catch(() => {});
    dataPromise.catch(() => {});
  };
  // A linked chat gets the few connections to the server first; the start-up lists wait for it.
  const chatFirst = !!snapshot && !!parseDeepLink(location.hash);
  if (!chatFirst) requestStartData();
  let user;
  let data = null;
  let revalidating = false;
  if (snapshot) {
    user = snapshot.user;
    saved = snapshot;
    await initI18n(user);
    applyStaticI18n();
    setMe(user);
    applyAll(snapshot.data);
    revalidating = true;
  } else {
    let signedIn = true;
    try {
      ({ user } = await mePromise);
      await initI18n(user);
    } catch {
      signedIn = false;
      await initI18n(null);
      applyStaticI18n();
      user = await renderAuth(root);
    }
    applyStaticI18n();
    setMe(user);
    data = await loadAll(signedIn ? dataPromise : undefined);
    saveSnapshot(user, data);
  }
  rememberServerName();
  root.innerHTML = '<div id="m-conn" class="m-conn hidden"></div><div id="m-callbar" class="m-callbar" hidden></div><div id="m-host" class="m-host"></div>';
  document.getElementById('m-conn').textContent = t('m.offline');
  wireRealtime();
  startAutoAway();
  const resume = resolveStartView(getPref('startView', null), state.uiPrefs?.landingView) === 'last';
  let lastPlace = null;
  try { lastPlace = JSON.parse(getPref('lastPlace', 'null')); } catch { /* stale value */ }
  initRouter(document.getElementById('m-host'));
  nav.onChange((stack) => {
    const place = restorablePlace(stack);
    setPref('lastPlace', place && JSON.stringify(place));
  });
  initCallSession();
  wireSharedViews();
  mountCallBar(document.getElementById('m-callbar'));
  const pushChat = (target) => {
    if (target.kind !== 'dm') window.__mcShowTab?.('servers');
    nav.push('chat', target);
  };
  const openInvite = async (code) => {
    history.replaceState(history.state, '', location.pathname + location.search);
    try {
      const info = await peekInvite(code);
      const text = info ? t('invites.joinConfirmTitle', { name: info.name }) : t('invites.joinConfirmTitleGeneric');
      if (!(await confirmSheet(text, { danger: false, okLabel: t('serverRail.joinButton') }))) return;
      const { kind, res } = await redeemInviteCode(code);
      setServers((await api.listServers()).servers);
      if (kind === 'channel') pushChat({ kind: 'channel', serverId: res.server.id, channelId: res.channelId });
    } catch { toast(t('serverRail.invalidInviteCode'), { type: 'error' }); }
  };
  const openLink = () => {
    const inviteCode = parseInviteHash(location.hash);
    if (inviteCode) { openInvite(inviteCode); return; }
    const target = parseDeepLink(location.hash);
    if (!target) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    pushChat(target);
  };
  window.addEventListener('hashchange', openLink);
  const linked = !!(parseInviteHash(location.hash) || parseDeepLink(location.hash));
  const chatLoaded = chatFirst
    ? new Promise((resolve) => { bus.on('m:chatLoaded', resolve); setTimeout(resolve, 4000); })
    : null;
  openLink();
  const restore = () => {
    if (!canRestore(lastPlace, state)) return false;
    nav.push(lastPlace.name, lastPlace.params);
    return true;
  };
  const pending = !linked && resume && !restore() && !!lastPlace;
  if (!resume) setPref('lastPlace', null);
  initShare();
  if (!revalidating) return;
  if (chatFirst) {
    await chatLoaded;
    requestStartData();
  }
  await revalidate(mePromise, dataPromise);
  // A server or DM first used last session is not in the cached start-up data yet.
  if (pending && nav.depth() === 1) restore();
}

// Menus, settings and dialogs shared with the desktop UI speak in desktop events.
function wireSharedViews() {
  setMenuPresenter(presentMenu);
  bus.on('ui:openProfile', ({ userId, serverId }) => openProfileSheet(userId, { serverId }));
  bus.on('ui:serverRemoved', (serverId) => removeServer(serverId));
  bus.on('ui:serverCreated', async (server) => { setServers((await api.listServers()).servers); bus.emit('m:showServer', server.id); });
  bus.on('ui:navigate', async (v) => {
    const jumpToMessageId = v.jumpToMessageId;
    if (v.type === 'dm') {
      closeTopSheet();
      nav.push('chat', { kind: 'dm', dmId: v.dmId, jumpToMessageId });
      if (v.autoOpenCall) nav.push('voice', { kind: 'dm', dmId: v.dmId });
      return;
    }
    if (v.type !== 'server') return;
    closeTopSheet();
    window.__mcShowTab?.('servers');
    const { serverId, channelId, threadId } = v;
    const detail = await ensureServerDetail(serverId);
    if (detail.server.kind === 'site') return nav.push('site', { serverId });
    if (threadId) return nav.push('chat', { kind: 'thread', serverId, channelId, threadId, jumpToMessageId });
    const channel = detail.channels.find((c) => c.id === channelId);
    if (!channel) {
      bus.emit('m:showServer', serverId);
      if (nav.depth() > 1) history.go(1 - nav.depth());
      return;
    }
    if (channel.type === 'voice' || channel.type === 'stage') return nav.push('voice', { kind: 'channel', serverId, channelId });
    if (channel.type === 'forum') return nav.push('forum', { serverId, channelId });
    nav.push('chat', { kind: 'channel', serverId, channelId, jumpToMessageId });
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const reg = await navigator.serviceWorker.ready;
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.startsWith(location.origin));
      reg.active?.postMessage({ precache: urls });
    } catch { /* no secure context, or the certificate is not accepted for workers */ }
  });
}

// The cached start-up data still holds the old profile choice.
bus.on('ui:landingView', () => {
  setPref('startView', null);
  saved = null;
  clearSnapshot();
});

let reloading = false;
bus.on('m:unauthorized', async () => {
  if (reloading) return;
  reloading = true;
  saved = null;
  await clearSnapshot();
  location.reload();
});

registerServiceWorker();
boot();
