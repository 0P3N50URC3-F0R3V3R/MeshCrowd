'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage, session, desktopCapturer, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { buildTrayIconPNG, buildBlinkFrames, buildErrorFrames } = require('./trayIcon');
const { pruneRecent, clearRecentOnFocus, quickMenuItems } = require('./trayState');
const { findMcrLink, inviteTarget } = require('./inviteUrl');
const { externalUrl } = require('./externalUrl');
const { isPermissionAllowed, isServerOrigin, isLocalAppPage } = require('./permissions');
const knownServers = require('./knownServers');

// `-dev`/`--dev` is the one supported "show debugging stuff" switch: gates the DevTools shortcut
// (see setupDevToolsGate below) and the start-client.bat console window — nothing else changes.
const isDev = process.argv.includes('--dev') || process.argv.includes('-dev');

// The portable build (Client/MeshCrowd.exe, see scripts/build-client.js) keeps everything next to the
// exe instead of in %APPDATA%, so the folder can be copied between machines. Running through the
// stock electron.exe (npm run electron) keeps the normal per-user location.
if (path.basename(process.execPath).toLowerCase() !== 'electron.exe') {
  app.setPath('userData', path.join(path.dirname(process.execPath), 'data'));
}

const CONFIG_PATH = path.join(app.getPath('userData'), 'dismesh-client-config.json');

const DEFAULT_CLIENT_CONFIG = {
  serverUrl: null, trustedFingerprints: {}, closeToTray: false, startMinimized: false, startWithWindows: false,
  trayIconColor: null, trayBadgeColors: {}, windowBounds: null, handleInviteLinks: true,
  knownServers: [], swarm: { show: false, trackers: [] },
};

// A hand-edited or older config file may lack keys the code dereferences unguarded (trustedFingerprints
// in the certificate-error handler threw there), so every load is laid over the defaults.
function loadClientConfig() {
  try {
    const cfg = { ...DEFAULT_CLIENT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };
    if (!cfg.trustedFingerprints || typeof cfg.trustedFingerprints !== 'object') cfg.trustedFingerprints = {};
    // A login is kept until the user logs off: older "this session only" answers become "keep".
    cfg.knownServers = Array.isArray(cfg.knownServers) ? cfg.knownServers.map((e) => (e && e.signIn === 'session' ? { ...e, signIn: 'keep' } : e)) : [];
    cfg.swarm = { ...DEFAULT_CLIENT_CONFIG.swarm, ...(cfg.swarm && typeof cfg.swarm === 'object' ? cfg.swarm : {}) };
    return cfg;
  } catch {
    return { ...DEFAULT_CLIENT_CONFIG, trustedFingerprints: {}, trayBadgeColors: {}, knownServers: [], swarm: { ...DEFAULT_CLIENT_CONFIG.swarm } };
  }
}

function saveClientConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
}

// One client per profile: a second launch (start-client.bat again while the first is hidden in the
// tray) would otherwise add a second tray icon, and every extra process is one more icon to leak.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit();

const downloads = require('./downloads');
let clientConfig = loadClientConfig();
if (clientConfig.disableHardwareAcceleration) app.disableHardwareAcceleration();
let mainWindow;
let pendingInvite = findMcrLink(process.argv); // an mcr:// link that started this process, handled once the window exists
let tray = null;
const recentNotifications = []; // most-recent-first, capped — feeds the tray menu's "Recent" section
let connectionLost = false; // renderer's socket to the server is down: tray + window icon flash the red forbidden sign
let trayBadge = { status: 'online', count: 0 }; // last badge state pushed from the renderer
let trayLabels = { open: 'Open MeshCrowd', recent: 'Recent', none: 'No recent notifications', logout: 'Log Out', quit: 'Quit MeshCrowd', unread: '{count} unread', undo: 'Undo', redo: 'Redo', cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select All', status: 'Status', statusOnline: '', statusIdle: '', statusDnd: '', statusInvisible: '', mute: '', deafen: '', settings: '' };
app.isQuitting = false;

const TRAY_RECENT_DEFAULT = 5;
const TRAY_RECENT_MAX = 15;
function trayRecentLimit() {
  const n = Number(clientConfig.trayRecentCount);
  return Number.isInteger(n) && n >= 0 && n <= TRAY_RECENT_MAX ? n : TRAY_RECENT_DEFAULT;
}

// What the renderer needs to decide whether the user is "looking" at a channel: the window state plus
// the two switches (Settings > Desktop App) that make a hidden/unfocused window count as not viewing.
function sendWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('dismesh:window-state', {
    hidden: !mainWindow.isVisible() || mainWindow.isMinimized(),
    focused: mainWindow.isFocused(),
    notifyWhenHidden: clientConfig.notifyWhenHidden !== false,
    notifyWhenUnfocused: !!clientConfig.notifyWhenUnfocused,
  });
}

// Null until the logged-in page reports them; forgotten on every page load.
let userStatus = null;
let userCall = null;
const PAGE_LABELS = ['statusOnline', 'statusIdle', 'statusDnd', 'statusInvisible', 'mute', 'deafen', 'settings'];

function trayEntry(item) {
  if (item.submenu) return { label: item.label, enabled: !connectionLost, submenu: item.submenu.map(trayEntry) };
  return {
    label: item.label,
    enabled: !connectionLost || item.action !== 'settings' && !item.action.startsWith('status:'),
    ...(item.checked === undefined ? {} : { type: 'checkbox', checked: item.checked }),
    click: () => {
      if (item.action === 'settings') { mainWindow.show(); mainWindow.focus(); }
      mainWindow.webContents.send('dismesh:tray-action', item.action);
      // The tick moves only once the page reports the new state, so a failed change does not stick.
      rebuildTrayMenu();
    },
  };
}

function resetTrayPageState() {
  userStatus = null;
  userCall = null;
  for (const k of PAGE_LABELS) trayLabels[k] = '';
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const recentItems = recentNotifications.length
    ? recentNotifications.map((n) => ({
      label: `${n.title}: ${n.body}`.slice(0, 60) || n.title,
      click: () => {
        const i = recentNotifications.indexOf(n);
        if (i !== -1) recentNotifications.splice(i, 1);
        rebuildTrayMenu();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show(); mainWindow.focus();
        mainWindow.webContents.send('dismesh:navigate-to', n);
      },
    }))
    : [{ label: trayLabels.none, enabled: false }];

  tray.setContextMenu(Menu.buildFromTemplate([
    { label: trayLabels.open, click: () => { mainWindow.show(); mainWindow.focus(); } },
    ...quickMenuItems(trayLabels, userStatus, userCall).map(trayEntry),
    { type: 'separator' },
    { label: trayLabels.recent, enabled: false },
    ...recentItems,
    { type: 'separator' },
    { label: trayLabels.logout, click: () => mainWindow.webContents.send('dismesh:request-logout') },
    { label: trayLabels.quit, click: () => { app.isQuitting = true; app.quit(); } },
  ]));
}

// Per-user customization (Settings > Desktop App > Tray Icon) - base circle color and/or a color
// override per presence state for the unread badge. Any field left unset in either just falls
// back to the built-in brand/status colors (see trayIcon.js's hexToRgb).
function trayTheme() {
  return { baseColor: clientConfig.trayIconColor, badgeColors: clientConfig.trayBadgeColors || {}, numberColor: clientConfig.trayNumberColor };
}

// Unread state: the whole icon fades between the plain ghost and a full-size count disc, each way taking
// BLINK_HALF_MS, until everything is read and the plain icon returns.
const BLINK_STEPS = 8;
const BLINK_HALF_MS = 350;
let blinkTimer = null;
let blinkKey = '';

function stopBlink() {
  clearInterval(blinkTimer);
  blinkTimer = null;
  blinkKey = '';
  setWindowIconFlash(false);
}

const pulseEnabled = () => clientConfig.trayPulse !== false;

let windowFlashed = false;
function setWindowIconFlash(on) {
  if (on === windowFlashed || !mainWindow || mainWindow.isDestroyed()) return;
  windowFlashed = on;
  mainWindow.setIcon(on ? nativeImage.createFromBuffer(buildErrorFrames(trayTheme(), 1)[1]) : appIconImage());
}

function startBlink() {
  const lost = connectionLost;
  const key = JSON.stringify([lost, pulseEnabled(), trayBadge.status, trayBadge.count > 9 ? 10 : trayBadge.count, trayTheme()]);
  if (blinkKey && key === blinkKey) return;
  stopBlink();
  blinkKey = key;
  const frames = (lost ? buildErrorFrames(trayTheme(), BLINK_STEPS) : buildBlinkFrames(trayBadge, trayTheme(), BLINK_STEPS)).map((png) => nativeImage.createFromBuffer(png));
  if (!lost && !pulseEnabled()) { tray.setImage(frames[BLINK_STEPS]); return; }
  const started = Date.now();
  let shown = -1;
  let flashed = false;
  tray.setImage(frames[0]);
  // Frame chosen from elapsed time, not from tick count, so timer jitter never stretches the blink.
  blinkTimer = setInterval(() => {
    if (!tray || tray.isDestroyed?.()) { stopBlink(); return; }
    const phase = ((Date.now() - started) % (2 * BLINK_HALF_MS)) / BLINK_HALF_MS; // 0..2
    const idx = Math.round((phase <= 1 ? phase : 2 - phase) * BLINK_STEPS);
    if (idx !== shown) { shown = idx; tray.setImage(frames[idx]); }
    if (lost && flashed !== (idx >= BLINK_STEPS / 2)) { flashed = !flashed; setWindowIconFlash(flashed); }
  }, 25);
}

function applyTrayBadge() {
  if (!tray) return;
  if (connectionLost || trayBadge.count > 0) startBlink();
  else {
    stopBlink();
    tray.setImage(nativeImage.createFromBuffer(buildTrayIconPNG({ status: trayBadge.status, count: 0 }, trayTheme())));
  }
  tray.setToolTip(trayBadge.count > 0 ? `MeshCrowd (${trayLabels.unread.replace('{count}', trayBadge.count > 99 ? '99+' : trayBadge.count)})` : 'MeshCrowd');
}

function setupTray() {
  tray = new Tray(nativeImage.createFromBuffer(buildTrayIconPNG(trayBadge, trayTheme())));
  tray.setToolTip('MeshCrowd');
  tray.on('click', () => { mainWindow.show(); mainWindow.focus(); });
  rebuildTrayMenu();
}

// `certificate.data` is PEM text; hash the decoded DER bytes so this matches both
// `openssl x509 -noout -fingerprint -sha256` and the fingerprint server/lib/certs.js prints
// on boot, so a user can actually verify what they're being asked to trust.
function fingerprintOf(certificate) {
  const der = Buffer.from(certificate.data.replace(/-----(BEGIN|END) CERTIFICATE-----|\s/g, ''), 'base64');
  return crypto.createHash('sha256').update(der).digest('hex').match(/../g).join(':').toUpperCase();
}

// Self-signed certs are expected (Dismesh servers generate their own). Instead of blindly
// trusting them, pin the fingerprint per-host on first connect and warn loudly if it ever
// changes (same trust-on-first-use model Element/Matrix clients use for homeservers).
function setupCertHandling() {
  app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
    event.preventDefault();
    const host = new URL(url).host;
    const fp = fingerprintOf(certificate);
    const known = clientConfig.trustedFingerprints[host];

    if (known === fp) {
      callback(true);
      return;
    }

    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: known ? 'warning' : 'question',
      buttons: known ? ['Cancel (recommended)', 'Trust new certificate anyway'] : ['Cancel', 'Trust this server'],
      defaultId: 0,
      cancelId: 0,
      title: known ? 'Server certificate changed!' : 'Untrusted server certificate',
      message: known
        ? `The certificate for ${host} has changed since you last connected. This could mean the server was reinstalled, or it could mean someone is intercepting your connection.`
        : `${host} is using a self-signed certificate (normal for a MeshCrowd server on your own network).`,
      detail: `Fingerprint (SHA-256): ${fp}\n\nOnly trust this if you recognize the server.`,
    });

    const trust = choice === 1;
    if (trust) {
      clientConfig.trustedFingerprints[host] = fp;
      saveClientConfig(clientConfig);
    }
    callback(trust);
  });
}

// Reuses the same hand-rolled PNG generator the tray icon already uses (count:0 draws just the
// plain brand circle, no badge) — a real branded icon with zero new asset files to maintain.
function appIconImage() {
  const brand = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  if (!brand.isEmpty()) return brand;
  return nativeImage.createFromBuffer(buildTrayIconPNG({ status: 'online', count: 0 }, trayTheme()));
}

// `windowBounds` is the user's last manually-resized/moved size+position (Settings has no UI for
// this — it's saved automatically). While maximized the un-maximized (normal) bounds are stored
// with `windowMaximized`, so the next start restores maximized and un-maximize still has a size.
function saveWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || mainWindow.isFullScreen()) return;
  const maximized = mainWindow.isMaximized();
  clientConfig.windowBounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
  clientConfig.windowMaximized = maximized;
  saveClientConfig(clientConfig);
}

function onScreenBounds(b) {
  if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y) || !b.width || !b.height) return false;
  const wa = screen.getDisplayMatching(b).workArea;
  return b.x < wa.x + wa.width - 100 && b.x + b.width > wa.x + 100 && b.y >= wa.y - 10 && b.y < wa.y + wa.height - 50;
}

// Size and position that keep the whole window on a screen: never larger than the display's work
// area, and shifted back in when a saved position hangs off an edge. Without the clamp a saved
// (or default) size bigger than the screen is centered with a negative x, so the left side - and
// the rail with it - ends up off-screen.
function fitBoundsToScreen(saved) {
  const hasPosition = onScreenBounds(saved);
  const wa = (hasPosition ? screen.getDisplayMatching(saved) : screen.getPrimaryDisplay()).workArea;
  const width = Math.min(saved?.width || 1280, wa.width);
  const height = Math.min(saved?.height || 820, wa.height);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  return {
    width,
    height,
    x: hasPosition ? clamp(saved.x, wa.x, wa.x + wa.width - width) : wa.x + Math.round((wa.width - width) / 2),
    y: hasPosition ? clamp(saved.y, wa.y, wa.y + wa.height - height) : wa.y + Math.round((wa.height - height) / 2),
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    ...fitBoundsToScreen(clientConfig.windowBounds),
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#313338',
    show: false,
    icon: appIconImage(),
    // Frameless but still a real, native-feeling window: no custom title bar to hand-roll,
    // dragging/double-click-to-maximize on the topbar's own -webkit-app-region:drag strip
    // (web/css/shell.css) is native Chromium behavior, and titleBarOverlay keeps real
    // minimize/maximize/close buttons (Windows/Linux only - macOS gets its own native traffic
    // lights via hiddenInset instead, no overlay concept there).
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' }
      : { titleBarStyle: 'hidden', titleBarOverlay: { color: '#1e1f22', symbolColor: '#dbdee1', height: 38 } }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // maximize() on a hidden window makes Windows show it, defeating start-minimized/tray start, so
  // when starting hidden the maximize is deferred until the user first brings the window back.
  let pendingMaximize = !!clientConfig.windowMaximized;
  const applyPendingMaximize = () => {
    if (!pendingMaximize || !mainWindow || mainWindow.isDestroyed()) return;
    pendingMaximize = false;
    mainWindow.maximize();
  };
  mainWindow.once('show', applyPendingMaximize);
  mainWindow.once('restore', applyPendingMaximize);

  mainWindow.once('ready-to-show', () => {
    if (!clientConfig.startMinimized) mainWindow.show();
    else if (!clientConfig.closeToTray) {
      mainWindow.removeListener('show', applyPendingMaximize);
      mainWindow.showInactive();
      mainWindow.minimize();
    }
  });

  let saveBoundsTimer = null;
  const scheduleSaveBounds = () => { clearTimeout(saveBoundsTimer); saveBoundsTimer = setTimeout(saveWindowBounds, 500); };
  mainWindow.on('focus', () => {
    if (!clearRecentOnFocus(trayBadge.count) || !recentNotifications.length) return;
    recentNotifications.length = 0;
    rebuildTrayMenu();
  });
  // Hiding to the tray doesn't reliably flip document.hidden in the renderer, so tell it directly.
  for (const ev of ['show', 'hide', 'minimize', 'restore', 'focus', 'blur']) mainWindow.on(ev, sendWindowState);
  mainWindow.webContents.on('did-finish-load', sendWindowState);
  mainWindow.webContents.on('did-finish-load', () => { recordServer(); });
  mainWindow.on('resize', scheduleSaveBounds);
  mainWindow.on('move', scheduleSaveBounds);
  mainWindow.on('maximize', scheduleSaveBounds);
  mainWindow.on('unmaximize', scheduleSaveBounds);

  // A monitor unplugged or a resolution change can strand the window off-screen: pull it back.
  const refit = () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized() || mainWindow.isFullScreen() || !mainWindow.isVisible()) return;
    const fitted = fitBoundsToScreen(mainWindow.getBounds());
    const cur = mainWindow.getBounds();
    if (fitted.x !== cur.x || fitted.y !== cur.y || fitted.width !== cur.width || fitted.height !== cur.height) mainWindow.setBounds(fitted);
  };
  screen.on('display-removed', refit);
  screen.on('display-metrics-changed', refit);

  // DevTools (what most people mean by "the console") only open when launched with -dev/--dev —
  // blocks the shortcut outright rather than just not auto-opening, so it can't be reached by
  // accident in a normal production run.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      if (clientConfig.f11Fullscreen !== false) mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return;
    }
    if (isDev) return;
    const isF12 = input.key === 'F12';
    const isCtrlShiftI = input.control && input.shift && input.key.toLowerCase() === 'i';
    const isCmdOptI = input.meta && input.alt && input.key.toLowerCase() === 'i';
    if (isF12 || isCtrlShiftI || isCmdOptI) event.preventDefault();
  });

  mainWindow.webContents.on('context-menu', (event, params) => {
    const items = [];
    if (params.isEditable) {
      for (const s of params.dictionarySuggestions || []) items.push({ label: s, click: () => mainWindow.webContents.replaceMisspelling(s) });
      if (items.length) items.push({ type: 'separator' });
      items.push({ role: 'undo', label: trayLabels.undo }, { role: 'redo', label: trayLabels.redo }, { type: 'separator' }, { role: 'cut', label: trayLabels.cut }, { role: 'copy', label: trayLabels.copy }, { role: 'paste', label: trayLabels.paste }, { role: 'selectAll', label: trayLabels.selectAll });
    } else if (params.selectionText) {
      items.push({ role: 'copy', label: trayLabels.copy }, { role: 'selectAll', label: trayLabels.selectAll });
    } else if (params.linkURL) {
      items.push({ label: params.linkURL, enabled: false }, { role: 'copy', label: trayLabels.copy });
    } else return;
    Menu.buildFromTemplate(items).popup({ window: mainWindow });
  });

  // Posted links render with target="_blank" (see web/js/utils.js renderMessageContent) — open
  // those in the system browser instead of a second Electron window, and refuse any attempt to
  // navigate the main window itself away from the configured server.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const ext = externalUrl(url);
    if (ext) shell.openExternal(ext);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    let target;
    try { target = new URL(url); } catch { event.preventDefault(); return; }
    const isLocalFile = target.protocol === 'file:';
    const isConfiguredServer = isServerOrigin(url, clientConfig.serverUrl);
    if (!isLocalFile && !isConfiguredServer) {
      event.preventDefault();
      const ext = externalUrl(url);
      if (ext) shell.openExternal(ext);
    }
  });
  // Site pages live in an iframe: keep them on the configured server, send anything else to the OS browser.
  mainWindow.webContents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame) return;
    let target;
    try { target = new URL(event.url); } catch { return; }
    if (target.protocol === 'about:' || target.protocol === 'data:' || target.protocol === 'blob:') return;
    if (!isServerOrigin(target.href, clientConfig.serverUrl)) {
      event.preventDefault();
      const ext = externalUrl(target.href);
      if (ext) shell.openExternal(ext);
    }
  });

  // Logoff/shutdown: Windows ends the process without a normal quit, so clean up here.
  mainWindow.on('session-end', destroyTray);

  mainWindow.on('close', (event) => {
    clearTimeout(saveBoundsTimer);
    saveWindowBounds();
    if (!app.isQuitting && clientConfig.closeToTray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // A renderer crash or hang otherwise leaves whatever was on screen frozen (often a blank page
  // mid-navigation) with no way back short of quitting — reload the configured target instead.
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    if (details.reason !== 'clean-exit') loadTarget();
  });
  mainWindow.webContents.on('unresponsive', () => {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['Wait', 'Reload'],
      defaultId: 1,
      title: 'MeshCrowd is not responding',
      message: 'The window has stopped responding.',
    });
    if (choice === 1) loadTarget();
  });

  mainWindow.webContents.on('did-navigate', (event, url) => {
    // A new document starts unprotected and asks again. Only committed navigations: a download or a
    // refused link must not uncover the page that stays on screen.
    mainWindow.setContentProtection(false);
    resetTrayPageState();
    if (!url.startsWith('file:')) clearTimeout(connectTimer);
  });
  mainWindow.webContents.on('did-fail-load', (event, errorCode, description, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || validatedURL.startsWith('file:')) return;
    clearTimeout(connectTimer);
    showConnectPage(validatedURL, true);
  });

  loadTarget();
}

const CONNECT_TIMEOUT_MS = 20000;
let connectTimer = null;

function showConnectPage(url, failed) {
  let host = '';
  try { host = new URL(url).host; } catch { /* leave blank */ }
  const query = failed ? { host, failed: '1' } : { host };
  return mainWindow.loadFile(path.join(__dirname, 'renderer', 'connecting.html'), { query }).catch(() => {});
}

// A dead server leaves Chromium waiting on the old (blank) page for a long time: show a spinner
// while the real load is pending, and a retry / change-server page when it fails or stalls.
async function loadServer(url) {
  clearTimeout(connectTimer);
  await showConnectPage(url, false);
  mainWindow.loadURL(url).catch(() => {});
  connectTimer = setTimeout(() => {
    mainWindow.webContents.stop();
    showConnectPage(url, true);
  }, CONNECT_TIMEOUT_MS);
}

function loadTarget() {
  if (clientConfig.serverUrl) {
    loadServer(clientConfig.serverUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, 'renderer', 'connect.html'));
  }
}

// Server-changing IPCs are for the bundled connect/connecting pages only; a page loaded from the
// (remote) server must not be able to repoint the client.
const RENDERER_DIR = path.join(__dirname, 'renderer');
function fromLocalPage(event) {
  return isLocalAppPage(event.senderFrame?.url || event.sender.getURL(), RENDERER_DIR);
}

ipcMain.handle('dismesh:get-config', (event) => (fromLocalPage(event) ? clientConfig : null));

ipcMain.handle('dismesh:open-external', (event, rawUrl) => {
  const ext = externalUrl(rawUrl);
  if (!ext) return false;
  shell.openExternal(ext);
  return true;
});

ipcMain.handle('dismesh:set-server', (event, rawUrl) => {
  if (!fromLocalPage(event)) return { ok: false, error: 'Not allowed from this page.' };
  let url;
  try {
    url = new URL(rawUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('bad protocol');
  } catch {
    return { ok: false, error: 'Enter a valid URL, e.g. https://192.168.1.10:8443' };
  }

  if (url.protocol === 'http:') {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['Cancel', 'Connect anyway'],
      defaultId: 0,
      cancelId: 0,
      title: 'Unencrypted connection',
      message: `${url.host} is plain HTTP, not HTTPS.`,
      detail: 'Your login and messages would be sent unencrypted, and this skips certificate '
        + 'verification entirely. Only do this for local testing on a server you control.',
    });
    if (choice !== 1) return { ok: false, error: 'Connection cancelled.' };
  }

  clientConfig.serverUrl = url.toString();
  saveClientConfig(clientConfig);
  loadTarget();
  return { ok: true };
});

const recordedOrigins = new Set();
const PAGE_INFO_SCRIPT = `(async () => {
  try {
    const c = await (await fetch('/api/config')).json();
    const i = c.instance || {};
    let icon = '';
    if (i.hasIcon) {
      const b = await (await fetch('/instance/icon')).blob();
      icon = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(b); });
    }
    return { name: i.name || '', icon };
  } catch { return null; }
})()`;

// Remembers the server once per run; the page's answer is untrusted and is cleaned by knownServers.upsert.
async function recordServer() {
  const pageUrl = mainWindow.webContents.getURL();
  if (!clientConfig.serverUrl || !isServerOrigin(pageUrl, clientConfig.serverUrl)) return;
  const origin = knownServers.normalizeOrigin(pageUrl);
  if (!origin || recordedOrigins.has(origin)) return;
  recordedOrigins.add(origin);
  let info = null;
  try { info = await mainWindow.webContents.executeJavaScript(PAGE_INFO_SCRIPT); } catch { /* page unusable: still remember the address */ }
  clientConfig.knownServers = knownServers.setSignIn(knownServers.upsert(clientConfig.knownServers, { url: origin, name: info && info.name, icon: info && info.icon }, Date.now()), origin, 'keep');
  saveClientConfig(clientConfig);
}

ipcMain.handle('dismesh:get-known-servers', (event) => (fromLocalPage(event) ? clientConfig.knownServers : []));

ipcMain.handle('dismesh:forget-known-server', (event, url) => {
  if (!fromLocalPage(event)) return [];
  clientConfig.knownServers = knownServers.remove(clientConfig.knownServers, url);
  saveClientConfig(clientConfig);
  return clientConfig.knownServers;
});

ipcMain.handle('dismesh:set-swarm-settings', (event, settings) => {
  if (!fromLocalPage(event) || !settings || typeof settings !== 'object') return clientConfig.swarm;
  if (typeof settings.show === 'boolean') clientConfig.swarm.show = settings.show;
  if (Array.isArray(settings.trackers)) {
    const out = [];
    for (const raw of settings.trackers) {
      try {
        const u = new URL(String(raw).trim());
        if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) continue;
        const base = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
        if (!out.includes(base)) out.push(base);
      } catch { /* skip invalid entries */ }
    }
    clientConfig.swarm.trackers = out.slice(0, 20);
  }
  saveClientConfig(clientConfig);
  return clientConfig.swarm;
});

let switchPending = false;

// Asked for by a server's own login page. Never silent: the user always confirms the target host.
ipcMain.handle('dismesh:switch-server', async (event, rawUrl) => {
  const sender = event.senderFrame;
  if (!sender || sender !== event.sender.mainFrame || !isServerOrigin(sender.url, clientConfig.serverUrl) || switchPending) return { ok: false };
  const origin = knownServers.switchTarget(rawUrl, clientConfig.knownServers);
  if (!origin || origin === knownServers.normalizeOrigin(clientConfig.serverUrl)) return { ok: false };
  switchPending = true;
  try {
    const hu = app.getLocale().toLowerCase().startsWith('hu');
    const to = new URL(origin).host;
    const from = new URL(clientConfig.serverUrl).host;
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'question', buttons: hu ? ['Mégse', 'Váltás'] : ['Cancel', 'Switch'], defaultId: 0, cancelId: 0,
      title: hu ? 'Szerverváltás' : 'Switch server',
      message: hu ? `Átváltasz a(z) ${to} szerverre?` : `Switch to ${to}?`,
      detail: hu ? `Elhagyod a(z) ${from} szervert. A bejelentkezésed ott megmarad.` : `You will leave ${from}. Your sign-in there is kept.`,
    });
    if (response !== 1) return { ok: false };
    clientConfig.serverUrl = `${origin}/`;
    saveClientConfig(clientConfig);
    loadTarget();
    return { ok: true };
  } finally { switchPending = false; }
});

// Asked for by a server's own login page. Only opens the bundled picker: the saved server stays until
// the user chooses another one there.
ipcMain.handle('dismesh:change-server', (event) => {
  const sender = event.senderFrame;
  if (!sender || sender !== event.sender.mainFrame || !isServerOrigin(sender.url, clientConfig.serverUrl)) return { ok: false };
  clearTimeout(connectTimer);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'connect.html'));
  return { ok: true };
});

ipcMain.handle('dismesh:retry-connect', (event) => {
  if (!fromLocalPage(event)) return { ok: false };
  loadTarget();
  return { ok: true };
});

ipcMain.handle('dismesh:forget-server', (event) => {
  if (!fromLocalPage(event)) return { ok: false };
  clearTimeout(connectTimer);
  clientConfig.serverUrl = null;
  saveClientConfig(clientConfig);
  loadTarget();
  return { ok: true };
});

ipcMain.handle('dismesh:get-network-interfaces', () => {
  const out = [];
  for (const [name, addrs] of Object.entries(require('node:os').networkInterfaces())) {
    for (const a of addrs || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, address: a.address });
  }
  return out;
});

// Keeps cookies and localStorage so the user stays logged in and keeps their settings.
ipcMain.handle('dismesh:clear-cache', async () => {
  const ses = session.defaultSession;
  try {
    const before = await ses.getCacheSize();
    await ses.clearCache();
    await ses.clearStorageData({ storages: ['indexdb', 'cachestorage', 'serviceworkers', 'filesystem', 'websql', 'shadercache'] });
    return { ok: true, freedBytes: before };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('dismesh:get-app-settings', () => ({
  downloadMode: clientConfig.downloadMode === 'folder' ? 'folder' : 'ask',
  downloadDir: clientConfig.downloadDir || '',
  defaultDownloadDir: app.getPath('downloads'),
  closeToTray: !!clientConfig.closeToTray,
  startMinimized: !!clientConfig.startMinimized,
  startWithWindows: !!clientConfig.startWithWindows,
  handleInviteLinks: clientConfig.handleInviteLinks !== false,
  f11Fullscreen: clientConfig.f11Fullscreen !== false,
  trayRecentCount: trayRecentLimit(),
  notifyWhenHidden: clientConfig.notifyWhenHidden !== false,
  notifyWhenUnfocused: !!clientConfig.notifyWhenUnfocused,
  trayIconColor: clientConfig.trayIconColor || null,
  trayBadgeColors: clientConfig.trayBadgeColors || {},
  trayNumberColor: clientConfig.trayNumberColor || null,
  trayPulse: pulseEnabled(),
  disableHardwareAcceleration: !!clientConfig.disableHardwareAcceleration,
}));

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const TRAY_BADGE_STATES = ['online', 'idle', 'dnd', 'offline'];

// Whitelist of keys the renderer is allowed to touch here — anything else in the payload is
// silently dropped rather than merged into clientConfig, so a new settings key can't be added to
// this object without an explicit decision about whether the renderer should control it.
const APP_SETTINGS_KEYS = ['closeToTray', 'startMinimized', 'startWithWindows', 'trayIconColor', 'trayBadgeColors', 'handleInviteLinks', 'f11Fullscreen', 'downloadMode', 'downloadDir', 'trayRecentCount', 'notifyWhenHidden', 'notifyWhenUnfocused', 'trayNumberColor', 'trayPulse', 'disableHardwareAcceleration'];

ipcMain.handle('dismesh:set-app-settings', (event, settings) => {
  if (!settings || typeof settings !== 'object') return { ok: false, error: 'invalid settings' };
  for (const key of APP_SETTINGS_KEYS) {
    if (settings[key] === undefined) continue;
    if (key === 'closeToTray') clientConfig.closeToTray = !!settings.closeToTray;
    if (key === 'startMinimized') clientConfig.startMinimized = !!settings.startMinimized;
    if (key === 'startWithWindows') {
      clientConfig.startWithWindows = !!settings.startWithWindows;
      app.setLoginItemSettings({ openAtLogin: clientConfig.startWithWindows });
    }
    if (key === 'downloadMode' && downloads.MODES.includes(settings.downloadMode)) clientConfig.downloadMode = settings.downloadMode;
    if (key === 'downloadDir') {
      const dir = settings.downloadDir === '' ? '' : downloads.normalizeDir(settings.downloadDir);
      if (dir === null) return { ok: false, error: 'invalid-path' };
      if (dir) {
        try { require('node:fs').mkdirSync(dir, { recursive: true }); } catch { return { ok: false, error: 'unwritable-path' }; }
      }
      clientConfig.downloadDir = dir;
    }
    if (key === 'notifyWhenHidden') clientConfig.notifyWhenHidden = !!settings.notifyWhenHidden;
    if (key === 'notifyWhenUnfocused') clientConfig.notifyWhenUnfocused = !!settings.notifyWhenUnfocused;
    if (key === 'trayRecentCount') {
      const n = Number(settings.trayRecentCount);
      if (Number.isInteger(n) && n >= 0 && n <= TRAY_RECENT_MAX) {
        clientConfig.trayRecentCount = n;
        recentNotifications.length = Math.min(recentNotifications.length, n);
        rebuildTrayMenu();
      }
    }
    if (key === 'f11Fullscreen') clientConfig.f11Fullscreen = !!settings.f11Fullscreen;
    if (key === 'handleInviteLinks') {
      clientConfig.handleInviteLinks = !!settings.handleInviteLinks;
      setProtocolRegistered(clientConfig.handleInviteLinks);
    }
    // null clears back to the default brand/status color; anything else must be a clean 6-digit
    // hex or it's silently ignored rather than reaching the tray-icon pixel buffer malformed.
    if (key === 'trayIconColor') {
      if (settings.trayIconColor === null || HEX_COLOR_RE.test(settings.trayIconColor)) {
        clientConfig.trayIconColor = settings.trayIconColor;
      }
    }
    if (key === 'trayNumberColor' && (settings.trayNumberColor === null || HEX_COLOR_RE.test(settings.trayNumberColor))) clientConfig.trayNumberColor = settings.trayNumberColor;
    if (key === 'trayPulse') clientConfig.trayPulse = !!settings.trayPulse;
    if (key === 'disableHardwareAcceleration') clientConfig.disableHardwareAcceleration = !!settings.disableHardwareAcceleration;
    if (key === 'trayBadgeColors' && typeof settings.trayBadgeColors === 'object') {
      const cleaned = {};
      for (const state of TRAY_BADGE_STATES) {
        const v = settings.trayBadgeColors[state];
        if (v === null || HEX_COLOR_RE.test(v)) cleaned[state] = v;
        else if (clientConfig.trayBadgeColors?.[state]) cleaned[state] = clientConfig.trayBadgeColors[state];
      }
      clientConfig.trayBadgeColors = cleaned;
    }
  }
  saveClientConfig(clientConfig);
  applyTrayBadge();
  sendWindowState();
  return {
    ok: true,
    downloadMode: clientConfig.downloadMode === 'folder' ? 'folder' : 'ask',
    downloadDir: clientConfig.downloadDir || '',
    closeToTray: !!clientConfig.closeToTray,
    startMinimized: !!clientConfig.startMinimized,
    startWithWindows: !!clientConfig.startWithWindows,
    handleInviteLinks: clientConfig.handleInviteLinks !== false,
    f11Fullscreen: clientConfig.f11Fullscreen !== false,
    trayRecentCount: trayRecentLimit(),
    notifyWhenHidden: clientConfig.notifyWhenHidden !== false,
    notifyWhenUnfocused: !!clientConfig.notifyWhenUnfocused,
    trayIconColor: clientConfig.trayIconColor || null,
    trayBadgeColors: clientConfig.trayBadgeColors || {},
  };
});

// mcr:// invite links (see docs/superpowers/specs/2026-10-27-invite-links-design.md). On unless the
// user turned it off in Settings. A dev run through electron.exe needs the app path as an argument.
function protocolArgs() {
  return process.defaultApp && process.argv[1] ? [path.resolve(process.argv[1])] : [];
}

function setProtocolRegistered(on) {
  if (on) app.setAsDefaultProtocolClient('mcr', process.execPath, protocolArgs());
  else app.removeAsDefaultProtocolClient('mcr', process.execPath, protocolArgs());
}

// Run at every start: the registry entry points at one exe path, so a moved folder or a deleted key
// is repaired by the next launch of the client from its new place.
function ensureProtocolRegistered() {
  if (clientConfig.handleInviteLinks === false) return;
  if (!app.isDefaultProtocolClient('mcr', process.execPath, protocolArgs())) setProtocolRegistered(true);
}

// A link never joins anything by itself: switching to another server needs an explicit OK showing the
// host, and the web UI then asks again before the join.
function handleInviteLink(link) {
  if (!mainWindow || mainWindow.isDestroyed()) { pendingInvite = link; return; }
  const target = inviteTarget(link, clientConfig.serverUrl);
  if (!target.sameServer) {
    mainWindow.show(); mainWindow.focus();
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'question',
      buttons: ['Cancel', 'Open this server'],
      defaultId: 0,
      cancelId: 0,
      title: 'Invite link',
      message: `Open an invite to ${link.host}?`,
      detail: `This client will switch to https://${link.host} and ask before joining. Only continue if you trust whoever sent you the link.`,
    });
    if (choice !== 1) return;
    clientConfig.serverUrl = target.origin;
    saveClientConfig(clientConfig);
  }
  loadServer(target.url);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// Pushed from the renderer every time it decides a desktop notification is warranted (see
// web/js/views/shell.js onNotify) — keeps the tray's "Recent" menu in sync even while the
// window is hidden in the background.
ipcMain.on('dismesh:push-notification', (event, n) => {
  recentNotifications.unshift(n);
  recentNotifications.length = Math.min(recentNotifications.length, trayRecentLimit());
  rebuildTrayMenu();
});

// Pushed from the renderer whenever the global unread count or the user's own presence status
// changes (see web/js/views/shell.js pushUnreadBadge) — redraws the tray icon in place.
// Hides the window from screenshots and screen sharing while the page shows protected content. Linux
// has no support for this and macOS only partial; the call is harmless there.
ipcMain.on('dismesh:set-screen-protection', (event, on) => {
  if (mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents) mainWindow.setContentProtection(!!on);
});

ipcMain.on('dismesh:set-tray-labels', (event, labels) => {
  if (!labels || typeof labels !== 'object') return;
  for (const k of Object.keys(trayLabels)) {
    if (typeof labels[k] === 'string' && labels[k].length < 80) trayLabels[k] = labels[k];
  }
  rebuildTrayMenu();
  applyTrayBadge();
});

ipcMain.on('dismesh:set-tray-badge', (event, { status, count, call } = {}) => {
  trayBadge = { status: status || 'online', count: Number(count) || 0 };
  const nextCall = call ? { muted: !!call.muted, deafened: !!call.deafened } : null;
  if (userStatus !== trayBadge.status || JSON.stringify(userCall) !== JSON.stringify(nextCall)) {
    userStatus = trayBadge.status;
    userCall = nextCall;
    rebuildTrayMenu();
  }
  applyTrayBadge();
});

ipcMain.on('dismesh:set-connection-lost', (event, lost) => {
  connectionLost = !!lost;
  rebuildTrayMenu();
  applyTrayBadge();
});

// The renderer saw (or read elsewhere) these scopes' notifications - drop them from the tray's "Recent" list.
ipcMain.on('dismesh:clear-notifications', (event, keys) => {
  if (!Array.isArray(keys)) return;
  recentNotifications.splice(0, recentNotifications.length, ...pruneRecent(recentNotifications, keys));
  rebuildTrayMenu();
});

// Screen sharing (web/js/views/voice.js's getDisplayMedia() call) is a no-op in Electron's
// Chromium without this — there's no browser chrome to show a picker, so Electron needs to be
// told how to satisfy the request itself. `useSystemPicker` hands it to the OS's own native
// screen/window picker on platforms that support one (Windows 10+, macOS); the handler function
// is the fallback for wherever that isn't available, defaulting to the first available screen
// rather than presenting a custom in-app chooser (not built — the native picker covers the
// common case, and this is the one part of the video/screen-share feature not live-verified in
// this session, since headless dev environments can't meaningfully exercise OS screen capture).
function setupPermissionHandlers() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(isPermissionAllowed(permission, details?.requestingUrl || webContents.getURL(), clientConfig.serverUrl));
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => (
    isPermissionAllowed(permission, details?.requestingUrl || requestingOrigin, clientConfig.serverUrl)
  ));
}

function setupDisplayMediaHandler() {
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
      callback({ video: sources[0], audio: 'loopback' });
    } catch {
      callback({});
    }
  }, { useSystemPicker: true });
}

app.on('open-url', (event, url) => {
  event.preventDefault();
  const link = findMcrLink([url]);
  if (link) handleInviteLink(link);
});

app.on('second-instance', (event, argv) => {
  const link = findMcrLink(argv);
  if (link) return handleInviteLink(link);
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

// ---- Updates -------------------------------------------------------------------------------------
// The update check, prompt and install. The candidate to install is always the one this process found
// itself; a page can only ask "check" and "apply", never name a download.
const { createUpdateService } = require('./updateService');
const { buildUpdaterArgs, launchUpdater } = require('./updateApply');
const { updateText } = require('./updateText');
const { showDownloadWindow } = require('./updateWindow');
const UPDATE_REPO = '0P3N50URC3-F0R3V3R/MeshCrowd';
const INSTALL_DIR = path.dirname(process.execPath);
const UPDATER_EXE = path.join(INSTALL_DIR, 'updater.exe');
let updateService = null;
let lastCandidate = null;
let pendingPrompt = null;
let callActive = false;
let updating = false;

function readOwnVersion() {
  for (const f of [path.join(__dirname, 'version.txt'), path.join(__dirname, '..', 'VERSION')]) {
    try { const v = fs.readFileSync(f, 'utf8').trim(); if (/^\d+\.\d+$/.test(v)) return v; } catch { /* try the next */ }
  }
  return null;
}
const OWN_VERSION = readOwnVersion();
const updatesSupported = () => process.platform === 'win32' && !!OWN_VERSION && path.basename(process.execPath).toLowerCase() !== 'electron.exe' && fs.existsSync(UPDATER_EXE);

function updateState() {
  return {
    updateChecks: clientConfig.updateChecks !== false,
    updateIgnored: clientConfig.updateIgnored || null,
    updateInstalledSha256: clientConfig.updateInstalledSha256 || null,
    updateInstalledAt: clientConfig.updateInstalledAt || null,
    updateLastCheck: clientConfig.updateLastCheck || 0,
  };
}

async function applyUpdate(candidate) {
  if (updating || !candidate) return;
  const text = updateText(app.getLocale());
  if (!candidate.asset.sha256) { shell.openExternal(candidate.pageUrl); return; }
  updating = true;
  const progress = showDownloadWindow(BrowserWindow, text);
  try {
    const zip = await updateService.download(candidate, (f) => { mainWindow?.setProgressBar(f); progress.set(f); });
    mainWindow?.setProgressBar(-1);
    progress.close();
    launchUpdater({
      spawnImpl: require('node:child_process').spawn, updaterSrc: UPDATER_EXE, tempDir: path.join(app.getPath('temp'), 'meshcrowd-update'),
      args: buildUpdaterArgs({ pid: process.pid, zip, target: INSTALL_DIR, exeName: path.basename(process.execPath), configPath: CONFIG_PATH, sha256: candidate.asset.sha256 }),
    });
    app.isQuitting = true;
    app.quit();
  } catch {
    updating = false;
    mainWindow?.setProgressBar(-1);
    progress.close();
    dialog.showMessageBox({ type: 'error', title: text.failedTitle, message: text.failed });
  }
}

function showUpdatePrompt(candidate) {
  const text = updateText(app.getLocale());
  lastCandidate = candidate;
  // No parent window: the box is asynchronous and leaves the chat and any call running underneath.
  dialog.showMessageBox({
    type: 'info', title: text.title, noLink: true,
    message: text.message.replace('{version}', candidate.version) + (candidate.prerelease ? text.prerelease : ''),
    detail: text.detail, buttons: [text.update, text.later, text.ignore], defaultId: 0, cancelId: 1,
  }).then(({ response }) => {
    if (response === 0) applyUpdate(candidate);
    else if (response === 2) { clientConfig.updateIgnored = { version: candidate.version, sha256: candidate.asset.sha256 }; saveClientConfig(clientConfig); }
  }).catch(() => {});
}

function startUpdates() {
  if (!updatesSupported()) return;
  updateService = createUpdateService({
    fetchImpl: (...a) => fetch(...a), version: OWN_VERSION, assetPattern: /^MeshCrowd-Client-Portable-.*\.zip$/, repo: UPDATE_REPO,
    apiBase: process.env.MESHCROWD_UPDATE_API || undefined,
    readState: updateState, writeState: (patch) => { Object.assign(clientConfig, patch); saveClientConfig(clientConfig); },
    firstDelayMs: Number(process.env.MESHCROWD_UPDATE_FIRST_DELAY_MS) || undefined,
    now: Date.now, random: Math.random, tempDir: path.join(app.getPath('temp'), 'meshcrowd-update'),
    onPrompt: (c) => { lastCandidate = c; if (callActive) pendingPrompt = c; else showUpdatePrompt(c); },
  });
  updateService.start();
}

ipcMain.on('dismesh:set-call-active', (event, on) => {
  callActive = !!on;
  if (!callActive && pendingPrompt) { const c = pendingPrompt; pendingPrompt = null; showUpdatePrompt(c); }
});
ipcMain.handle('dismesh:updates-get', () => (updatesSupported()
  ? { supported: true, version: OWN_VERSION, enabled: clientConfig.updateChecks !== false, lastCheck: clientConfig.updateLastCheck || 0 }
  : { supported: false }));
ipcMain.handle('dismesh:updates-set', (event, s) => {
  if (!updateService || typeof s?.enabled !== 'boolean') return { ok: false };
  clientConfig.updateChecks = s.enabled;
  saveClientConfig(clientConfig);
  if (s.enabled) updateService.start(); else updateService.stop();
  return { ok: true };
});
ipcMain.handle('dismesh:updates-check', async () => {
  if (!updateService) return { status: 'error' };
  const res = await updateService.checkNow(true);
  if (res.candidate) lastCandidate = res.candidate;
  return { status: res.status, candidate: res.candidate ? { version: res.candidate.version, prerelease: res.candidate.prerelease } : undefined };
});
ipcMain.handle('dismesh:restart-app', () => {
  app.isQuitting = true;
  app.relaunch();
  app.quit();
  return { ok: true };
});
ipcMain.handle('dismesh:updates-apply', () => { applyUpdate(lastCandidate); return { ok: !!lastCandidate }; });

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  setupCertHandling();
  setupPermissionHandlers();
  setupDisplayMediaHandler();
  downloads.setupDownloads({ session: session.defaultSession, ipcMain, dialog, shell, app, getWindow: () => mainWindow, getConfig: () => clientConfig });
  createWindow();
  setupTray();
  startUpdates();
  app.setLoginItemSettings({ openAtLogin: !!clientConfig.startWithWindows });
  ensureProtocolRegistered();
  if (pendingInvite) { const link = pendingInvite; pendingInvite = null; handleInviteLink(link); }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else mainWindow.show();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Windows only removes a tray icon when its owner deletes it (or the user hovers over a dead one),
// so every way this process can end has to run this: quit, signals, logoff/shutdown, crashes.
function destroyTray() {
  stopBlink();
  if (!tray) return;
  try { tray.destroy(); } catch { /* already gone */ }
  tray = null;
}

app.on('before-quit', () => {
  app.isQuitting = true;
  destroyTray();
});
app.on('will-quit', destroyTray);
app.on('quit', destroyTray);
process.on('exit', destroyTray);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => { app.isQuitting = true; destroyTray(); app.quit(); });
}
process.on('uncaughtException', (err) => {
  destroyTray();
  dialog.showErrorBox('MeshCrowd', String((err && err.stack) || err));
  app.exit(1);
});
