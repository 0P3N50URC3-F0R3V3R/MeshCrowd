'use strict';

const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const splitAuth = require('../lib/splitAuth');
const accounts = require('../lib/accounts');
const pendingLogin = require('../lib/pendingLogin');
const { authAudit } = require('../lib/authAudit');
const { db, DATA_DIR } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { SITE_PERMISSIONS, hasSite, hasSiteStrict } = require('../lib/permissions');
const noteQuota = require('../lib/noteQuota');
const { getSitePermissionBits } = require('../lib/siteAuth');
const { destroyAllSessionsForUser } = require('../lib/session');
const { toPublicUser } = require('../lib/publicUser');
const { effectiveMaxUploadMb } = require('../lib/uploads');
const { save: saveConfig } = require('../lib/config');
const siteSettings = require('../lib/siteSettings');
const hub = require('../socket/hub');
const { isOnline } = require('../lib/presence');
const { clipBio } = require('../lib/bio');
const { singleLine, displayName: cleanDisplayName } = require('../lib/textSanitize');
const { uploadSticker, createSticker, deleteSticker } = require('../lib/stickers');
const { uploadSound, createSound, deleteSound } = require('../lib/sounds');
const prune = require('../lib/prune');
const { logAudit } = require('../lib/auditLog');
const turnManager = require('../lib/turn/manager');
const sfu = require('../lib/sfu');
const sfuSocket = require('../socket/sfu');
const configSchema = require('../lib/configSchema');
const registration = require('../lib/registration');
const appConfig = require('../lib/config');
const log = require('../lib/logger').scoped('admin');

const who = (u) => `${String(u.username).replace(/[\u0000-\u001f]/g, ' ')} (id ${u.id})`;

const router = express.Router();

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Pushes the edited user's own fresh profile straight to their live connections, same mechanism
// as the self-presence sync on WS connect — otherwise an admin-edited name/avatar/email only
// shows up for that user after their next reload.
function syncTargetUser(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return;
  hub.notifyUser(userId, { type: 'presence', user: toPublicUser(user, { viewerIsSelf: true }) });
  hub.broadcastPresence(userId);
}

const AVATAR_ALLOWED = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const uploadUserAvatar = multer({
  storage: multer.diskStorage({
    destination: path.join(DATA_DIR, 'avatars'),
    filename: (req, file, cb) => {
      const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' }[file.mimetype] || '';
      cb(null, `${req.params.id}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, AVATAR_ALLOWED.has(file.mimetype)),
});

function requireSitePerm(flag) {
  return (req, res, next) => {
    if (!hasSite(req.sitePermissions || 0, flag)) return res.status(403).json({ error: 'missing site permission' });
    next();
  };
}

// A staffer can never grant/hold-via-role permission bits they don't already have themselves
// (unless they're a full SITE_ADMINISTRATOR) — otherwise MANAGE_SITE_ROLES alone is a path to
// full instance takeover. MANAGE_CONSOLE (shell access) is exempt from that bypass.
function assertCanGrant(req, permissionBits) {
  const mine = req.sitePermissions || 0;
  if ((permissionBits & SITE_PERMISSIONS.MANAGE_CONSOLE) && !hasSiteStrict(mine, SITE_PERMISSIONS.MANAGE_CONSOLE)) return false;
  if (hasSite(mine, SITE_PERMISSIONS.SITE_ADMINISTRATOR)) return true;
  return (permissionBits & ~mine) === 0;
}

function adminUserShape(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    email: u.email,
    avatarPath: u.avatar_path || null,
    bio: u.bio || '',
    online: isOnline(u.id),
    invisible: u.status === 'invisible',
    isDisabled: !!u.is_disabled,
    authMode: u.auth_mode || 'password',
    createdAt: u.created_at,
    notesQuotaMb: u.notes_quota_mb ?? null,
    notesUsedBytes: noteQuota.usedBytes(u.id),
    siteRoleIds: db.prepare('SELECT role_id FROM user_site_roles WHERE user_id = ?').all(u.id).map((r) => r.role_id),
  };
}

router.use(requireAuth, requireSitePerm(SITE_PERMISSIONS.VIEW_ADMIN_PANEL));
router.use('/security', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), require('./adminSecurity'));

router.get('/settings', (req, res) => {
  res.json({
    sessionTtlDays: siteSettings.getSessionTtlDays(),
    maxUploadMb: effectiveMaxUploadMb(),
    allowedAttachmentExtensions: siteSettings.getAllowedExtensions() || [],
    registrationMode: registration.getMode(),
    notesEnabled: appConfig.load().notesEnabled !== false,
  });
});

router.patch('/settings', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), (req, res) => {
  if (req.body?.sessionTtlDays !== undefined) {
    const days = Number(req.body.sessionTtlDays);
    if (!Number.isFinite(days)) return res.status(400).json({ error: 'sessionTtlDays must be a number' });
    siteSettings.set('session_ttl_days', Math.trunc(days));
  }
  if (req.body?.maxUploadMb !== undefined) {
    const mb = Number(req.body.maxUploadMb);
    if (!Number.isFinite(mb) || mb < 1 || mb > 10240) return res.status(400).json({ error: 'maxUploadMb must be between 1 and 10240' });
    saveConfig({ maxUploadMb: Math.round(mb) });
  }
  if (req.body?.notesEnabled !== undefined) {
    if (typeof req.body.notesEnabled !== 'boolean') return res.status(400).json({ error: 'notesEnabled must be a boolean' });
    saveConfig({ notesEnabled: req.body.notesEnabled });
    log.info(`${who(req.user)} turned Notes ${req.body.notesEnabled ? 'on' : 'off'}`);
  }
  if (req.body?.allowedAttachmentExtensions !== undefined) {
    const list = req.body.allowedAttachmentExtensions;
    if (!Array.isArray(list) || !list.every((s) => typeof s === 'string')) {
      return res.status(400).json({ error: 'allowedAttachmentExtensions must be an array of strings' });
    }
    siteSettings.setAllowedExtensions(list.map((s) => s.trim().toLowerCase()).filter(Boolean));
  }
  res.json({
    sessionTtlDays: siteSettings.getSessionTtlDays(),
    maxUploadMb: effectiveMaxUploadMb(),
    allowedAttachmentExtensions: siteSettings.getAllowedExtensions() || [],
    registrationMode: registration.getMode(),
    notesEnabled: appConfig.load().notesEnabled !== false,
  });
});

// ---- Registration mode (config.json: registrationMode) ----
router.get('/registration', (req, res) => res.json({ mode: registration.getMode() }));

router.patch('/registration', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), (req, res) => {
  const mode = req.body?.mode;
  if (!registration.MODES.includes(mode)) return res.status(400).json({ error: 'mode must be open, closed or invite' });
  appConfig.save({ registrationMode: mode });
  nudgeSwarm();
  require('../lib/logger').log(`[registration] mode set to ${mode} by user ${req.user.id}`);
  res.json({ mode: registration.getMode() });
});

// ---- Instance identity (config.json: instance) ----
const instanceProfile = require('../lib/instanceProfile');
const swarmWorker = require('../lib/swarmWorker').worker;
const nudgeSwarm = () => { if (appConfig.load().swarm.advertise) swarmWorker.announceNow(); };
const uploadInstanceImage = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024 + 1 } });
const siteAdminOnly = requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR);
const profileFail = (res, e) => {
  if (e instanceof instanceProfile.ProfileError) return res.status(e.status).json({ error: e.message });
  throw e;
};

router.get('/instance', siteAdminOnly, (req, res) => res.json(instanceProfile.get()));

router.patch('/instance', siteAdminOnly, (req, res) => {
  try {
    const out = instanceProfile.update({ name: req.body?.name, description: req.body?.description });
    require('../lib/logger').log(`[instance] profile updated by user ${req.user.id}`);
    nudgeSwarm();
    res.json(out);
  } catch (e) { profileFail(res, e); }
});

for (const [kind, set, clear] of [['logo', instanceProfile.setLogo, instanceProfile.clearLogo], ['icon', instanceProfile.setIcon, instanceProfile.clearIcon]]) {
  router.post(`/instance/${kind}`, siteAdminOnly, (req, res, next) => {
    uploadInstanceImage.single('file')(req, res, (err) => {
      if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: 'upload failed' });
      next();
    });
  }, (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'file required' });
    try {
      set(req.file.buffer, req.file.mimetype);
      require('../lib/logger').log(`[instance] ${kind} changed by user ${req.user.id}`);
      nudgeSwarm();
      res.json(instanceProfile.get());
    } catch (e) { profileFail(res, e); }
  });
  router.delete(`/instance/${kind}`, siteAdminOnly, (req, res) => {
    clear();
    nudgeSwarm();
    res.json(instanceProfile.get());
  });
}

// ---- MeshSwarm advertising (config.json: swarm) ----
const swarmView = () => { const cfg = appConfig.load(); return { ...cfg.swarm, status: swarmWorker.getStatus(), problem: require('../lib/swarmWorker').addressProblem(cfg) }; };

function normalizeTrackers(list) {
  if (!Array.isArray(list) || list.length > 20) return null;
  const out = [];
  for (const item of list) {
    let u;
    try { u = new URL(String(item).trim()); } catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return null;
    const base = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
    if (!out.includes(base)) out.push(base);
  }
  return out;
}

router.get('/swarm', siteAdminOnly, (req, res) => res.json(swarmView()));

router.patch('/swarm', siteAdminOnly, (req, res) => {
  const { advertise, trackers, intervalSeconds } = req.body || {};
  const patch = {};
  if (advertise !== undefined) {
    if (typeof advertise !== 'boolean') return res.status(400).json({ error: 'advertise must be a boolean' });
    patch.advertise = advertise;
  }
  if (trackers !== undefined) {
    const list = normalizeTrackers(trackers);
    if (!list) return res.status(400).json({ error: 'trackers must be at most 20 https addresses' });
    patch.trackers = list;
  }
  if (intervalSeconds !== undefined) {
    if (!Number.isInteger(intervalSeconds) || intervalSeconds < 60 || intervalSeconds > 86400) return res.status(400).json({ error: 'intervalSeconds must be between 60 and 86400' });
    patch.intervalSeconds = intervalSeconds;
  }
  if (Object.keys(patch).length) {
    appConfig.save({ swarm: patch });
    require('../lib/logger').log(`[swarm] settings changed by user ${req.user.id}: ${Object.keys(patch).join(',')}`);
    swarmWorker.announceNow();
  }
  res.json(swarmView());
});

router.post('/swarm/announce', siteAdminOnly, async (req, res) => {
  await swarmWorker.announceNow();
  res.json({ ok: true });
});

// ---- Calls: built-in STUN/TURN server and external ICE servers ----
const ICE_URL_RE = /^(stun|stuns|turn|turns):[^\s]+$/i;

const SFU_RESTART_KEYS = ['port', 'workers', 'announcedHost', 'enableTcp'];
const RECENT_FAILURE_MS = 30 * 60_000;

async function callsPayload() {
  const cfg = appConfig.load();
  const { secret, ...turn } = cfg.turn;
  const { startedWith, running, workers, error, rooms, transports, producers, consumers, bytesIn, bytesOut, connectFailures, lastConnectFailureAt, lastAutoRestart } = await sfu.stats();
  const avail = sfu.available();
  const { port, workers: configured, announcedHost, enableTcp, maxKbpsPerUser } = cfg.voice.sfu;
  const announced = sfu.announced(cfg);
  return {
    turn: { ...turn, secretSet: !!secret },
    iceServers: cfg.iceServers || [],
    lanNetworks: cfg.lanNetworks || [],
    publicHost: cfg.publicHost,
    status: turnManager.status(),
    voice: {
      mode: cfg.voice.mode,
      effectiveMode: sfu.effectiveMode(),
      available: avail.ok,
      reason: avail.ok ? null : avail.reason,
      announcedIsLan: startedWith ? startedWith.resolvedIsLan : announced.isLan,
      restartRequired: !!startedWith && (SFU_RESTART_KEYS.some((k) => startedWith[k] !== cfg.voice.sfu[k]) || announced.host !== startedWith.resolvedHost),
      sfu: { port, workers: configured, announcedHost, enableTcp, maxKbpsPerUser },
      status: { running, workers, error, rooms, transports, producers, consumers, bytesIn, bytesOut, connectFailures, lastConnectFailureAt, recentConnectFailure: !!lastConnectFailureAt && Date.now() - lastConnectFailureAt < RECENT_FAILURE_MS, lastAutoRestart: lastAutoRestart || null },
    },
  };
}

function validateVoicePatch(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { error: 'voice must be an object' };
  const out = {};
  const check = (key, raw, type) => {
    if (typeof raw !== type) throw new Error(`voice.${key} must be a ${type}`);
    return configSchema.coerce(`voice.${key}`, raw);
  };
  try {
    if (v.mode !== undefined) out.mode = check('mode', v.mode, 'string');
    if (v.sfu !== undefined) {
      const s = v.sfu;
      if (!s || typeof s !== 'object' || Array.isArray(s)) return { error: 'voice.sfu must be an object' };
      out.sfu = {};
      for (const k of ['port', 'workers', 'maxKbpsPerUser']) if (s[k] !== undefined) out.sfu[k] = check(`sfu.${k}`, s[k], 'number');
      if (s.enableTcp !== undefined) out.sfu.enableTcp = check('sfu.enableTcp', s.enableTcp, 'boolean');
      if (s.announcedHost !== undefined) {
        if (typeof s.announcedHost !== 'string' || s.announcedHost.length > 253 || /[\s/?#]/.test(s.announcedHost)) return { error: 'announcedHost must be a host name or address' };
        out.sfu.announcedHost = s.announcedHost.trim();
      }
    }
  } catch (err) {
    return { error: err.message };
  }
  return { value: out };
}

// The SFU binds port..port+workers-1 (UDP and TCP; workers 0 = automatic, at most 4).
function sfuPortConflict(cfg, sfuPatch, turnPatch = {}) {
  const port = sfuPatch.port ?? cfg.voice.sfu.port;
  const workers = sfuPatch.workers ?? cfg.voice.sfu.workers;
  const hi = port + (workers > 0 ? workers : 4) - 1;
  const range = `${port}-${hi}`;
  if (hi > 65535) return `the SFU port range ${range} ends above 65535; lower voice.sfu.port or the worker count`;
  const turn = { ...cfg.turn, ...turnPatch };
  const overlaps = (lo2, hi2) => port <= hi2 && lo2 <= hi;
  const taken = [
    ['the TURN port', turn.port, turn.port],
    ['the TURN relay range', turn.relayPortMin, turn.relayPortMax],
    ['the HTTP port', cfg.port, cfg.port],
    ...(cfg.useHttps ? [['the HTTPS port', cfg.httpsPort, cfg.httpsPort]] : []),
    ...(cfg.ssh.enabled ? [['the SSH console port', cfg.ssh.port, cfg.ssh.port]] : []),
  ];
  for (const [what, lo2, hi2] of taken) {
    if (overlaps(lo2, hi2)) return `the SFU port range ${range} overlaps ${what} (${lo2 === hi2 ? lo2 : `${lo2}-${hi2}`})`;
  }
  return null;
}

const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function validateTurnPatch(p) {
  const bool = (k) => p[k] === undefined || typeof p[k] === 'boolean';
  if (!['enabled', 'tcp', 'allowPrivatePeers', 'autoIp'].every(bool)) return 'enabled, tcp, allowPrivatePeers and autoIp must be booleans';
  if (p.autoIpSource !== undefined && !['upnp', 'stun', 'http'].includes(p.autoIpSource)) return 'autoIpSource must be upnp, stun or http';
  if (p.autoIpIntervalMinutes !== undefined && !intIn(p.autoIpIntervalMinutes, 1, 1440)) return 'autoIpIntervalMinutes must be 1-1440';
  if (p.autoIpStun !== undefined && (typeof p.autoIpStun !== 'string' || (p.autoIpStun !== '' && !/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/.test(p.autoIpStun)))) return 'autoIpStun must be host or host:port';
  if (p.autoIpUrl !== undefined && (typeof p.autoIpUrl !== 'string' || p.autoIpUrl.length > 500 || (p.autoIpUrl !== '' && !/^https?:\/\/[^\s]+$/i.test(p.autoIpUrl)))) return 'autoIpUrl must be an http or https URL';
  if (p.port !== undefined && !intIn(p.port, 1, 65535)) return 'port must be 1-65535';
  for (const k of ['relayPortMin', 'relayPortMax']) if (p[k] !== undefined && !intIn(p[k], 1024, 65535)) return `${k} must be 1024-65535`;
  if (p.maxAllocations !== undefined && !intIn(p.maxAllocations, 1, 100000)) return 'maxAllocations must be 1-100000';
  if (p.maxAllocationsPerUser !== undefined && !intIn(p.maxAllocationsPerUser, 1, 1000)) return 'maxAllocationsPerUser must be 1-1000';
  if (p.maxKbps !== undefined && !intIn(p.maxKbps, 0, 10_000_000)) return 'maxKbps must be 0-10000000';
  if (p.credentialTtlSeconds !== undefined && !intIn(p.credentialTtlSeconds, 300, 604800)) return 'credentialTtlSeconds must be 300-604800';
  if (p.externalIp !== undefined && p.externalIp !== '' && !turnManager.isIpv4(String(p.externalIp))) return 'externalIp must be an IPv4 address or empty';
  if (p.listenAddress !== undefined && !turnManager.isIpv4(String(p.listenAddress))) return 'listenAddress must be an IPv4 address';
  if (p.advertisedHost !== undefined && (typeof p.advertisedHost !== 'string' || p.advertisedHost.length > 253 || /[\s/?#]/.test(p.advertisedHost))) return 'advertisedHost must be a host name or address';
  if (p.realm !== undefined && !/^[A-Za-z0-9.-]{1,64}$/.test(String(p.realm))) return 'realm must be 1-64 letters, digits, dots or dashes';
  return null;
}

function validateIceServers(list) {
  if (!Array.isArray(list) || list.length > 10) return 'iceServers must be a list of at most 10 entries';
  for (const s of list) {
    if (!s || typeof s !== 'object') return 'each ICE server must be an object';
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    if (!urls.length || urls.length > 6 || !urls.every((u) => typeof u === 'string' && u.length < 300 && ICE_URL_RE.test(u))) return 'urls must be stun:, stuns:, turn: or turns: addresses';
    for (const k of ['username', 'credential']) if (s[k] !== undefined && (typeof s[k] !== 'string' || s[k].length > 300)) return `${k} must be a string`;
  }
  return null;
}

function validateLanNetworks(list) {
  if (!Array.isArray(list) || list.length > 32) return 'lanNetworks must be a list of at most 32 entries';
  for (const c of list) {
    const m = typeof c === 'string' && /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(c.trim());
    if (!m || m.slice(1, 5).some((o) => Number(o) > 255) || Number(m[5]) > 32) return 'lanNetworks entries must be IPv4 CIDRs like 192.168.3.0/24';
  }
  return null;
}

router.get('/calls', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), async (req, res) => res.json(await callsPayload()));

router.patch('/calls', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), async (req, res) => {
  const body = req.body || {};
  const patch = {};
  if (body.turn !== undefined) {
    if (!body.turn || typeof body.turn !== 'object') return res.status(400).json({ error: 'turn must be an object' });
    const allowed = ['enabled', 'port', 'listenAddress', 'tcp', 'externalIp', 'advertisedHost', 'relayPortMin', 'relayPortMax', 'realm', 'credentialTtlSeconds', 'allowPrivatePeers', 'maxAllocations', 'maxAllocationsPerUser', 'maxKbps', 'autoIp', 'autoIpSource', 'autoIpStun', 'autoIpUrl', 'autoIpIntervalMinutes'];
    const turn = Object.fromEntries(Object.entries(body.turn).filter(([k]) => allowed.includes(k)));
    const err = validateTurnPatch(turn);
    if (err) return res.status(400).json({ error: err });
    const cur = appConfig.load().turn;
    const lo = turn.relayPortMin ?? cur.relayPortMin;
    const hi = turn.relayPortMax ?? cur.relayPortMax;
    if (hi - lo < 9) return res.status(400).json({ error: 'the relay port range must hold at least 10 ports' });
    if (body.turn.rotateSecret === true) turn.secret = require('../lib/turn/credentials').newSecret();
    patch.turn = turn;
  }
  if (body.iceServers !== undefined) {
    const err = validateIceServers(body.iceServers);
    if (err) return res.status(400).json({ error: err });
    patch.iceServers = body.iceServers.map((s) => ({ urls: s.urls, ...(s.username ? { username: s.username } : {}), ...(s.credential ? { credential: s.credential } : {}) }));
  }
  if (body.lanNetworks !== undefined) {
    const err = validateLanNetworks(body.lanNetworks);
    if (err) return res.status(400).json({ error: err });
    patch.lanNetworks = body.lanNetworks.map((c) => c.trim());
  }
  if (body.voice !== undefined) {
    const { error, value } = validateVoicePatch(body.voice);
    if (error) return res.status(400).json({ error });
    patch.voice = value;
  }
  // Only a change is checked, so a conflict already stored (Launcher, console) cannot block other
  // saves such as the rollback to mesh. A TURN port change is checked while the SFU is in use.
  if (patch.voice || patch.turn) {
    const cur = appConfig.load();
    const sfuPatch = patch.voice?.sfu || {};
    const sfuMoved = ['port', 'workers'].some((k) => sfuPatch[k] !== undefined && sfuPatch[k] !== cur.voice.sfu[k]);
    const turnMoved = !!patch.turn && ['port', 'relayPortMin', 'relayPortMax'].some((k) => patch.turn[k] !== undefined && patch.turn[k] !== cur.turn[k]);
    const mode = patch.voice?.mode ?? cur.voice.mode;
    const enablingSfu = patch.voice?.mode === 'sfu' && cur.voice.mode !== 'sfu';
    const portError = sfuMoved || enablingSfu || (turnMoved && mode === 'sfu') ? sfuPortConflict(cur, sfuPatch, patch.turn) : null;
    if (portError) return res.status(400).json({ error: portError });
  }
  if (Object.keys(patch).length) {
    appConfig.save(patch);
    require('../lib/logger').log(`[calls] settings updated by user ${req.user.id}:`, patch.turn ? Object.keys(patch.turn).filter((k) => k !== 'secret').join(',') : '', patch.iceServers ? `iceServers=${patch.iceServers.length}` : '', patch.lanNetworks ? `lanNetworks=${patch.lanNetworks.length}` : '', patch.voice ? `voice=${Object.keys(patch.voice).join(',')}` : '');
    if (patch.turn) {
      await turnManager.reload();
      await sfuSocket.restartForAnnouncedChange();
    }
    if (patch.voice) {
      sfu.refreshMode();
      if (patch.voice.mode === 'sfu' && !sfu.status().running) await sfuSocket.start(log);
    }
  }
  res.json(await callsPayload());
});

router.post('/calls/test', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), async (req, res) => {
  res.json(await turnManager.selfTest());
});

router.post('/calls/check-ip', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), async (req, res) => {
  const result = await turnManager.checkWanIp();
  res.json({ ...result, calls: await callsPayload() });
});

router.post('/calls/detect-ip', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), async (req, res) => {
  const ip = await turnManager.detectExternalIp();
  if (!ip) return res.status(502).json({ error: 'could not reach a public STUN server' });
  res.json({ ip });
});

router.get('/stats', (req, res) => {
  const users = db.prepare("SELECT COUNT(*) AS c FROM users WHERE username != '__webhook__' AND is_bot = 0").get().c;
  const servers = db.prepare('SELECT COUNT(*) AS c FROM servers').get().c;
  const messages = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE event_type IS NULL').get().c;
  res.json({ users, servers, messages });
});

router.get('/users', requireSitePerm(SITE_PERMISSIONS.MANAGE_USERS), (req, res) => {
  // Excludes the reserved webhook-messages placeholder account (db/index.js WEBHOOK_SYSTEM_USER_ID)
  // — it's not a real account, nothing here to manage/disable/edit for it.
  const rows = db.prepare("SELECT * FROM users WHERE username != '__webhook__' AND is_bot = 0 ORDER BY id ASC").all();
  res.json({ users: rows.map(adminUserShape), notesQuotaDefaultMb: noteQuota.defaultQuotaMb() });
});

router.patch('/users/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_USERS), (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'user not found' });
  // MANAGE_USERS alone must not let staff edit/disable/reset-password on someone who outranks
  // them — same ceiling rule as assertCanGrant, applied to the target's own site permission bits.
  if (!assertCanGrant(req, getSitePermissionBits(target.id))) {
    return res.status(403).json({ error: 'cannot modify a user with permissions you do not hold' });
  }
  const { displayName, email, password, authKey, authSalt, isDisabled, bio, notesQuotaMb } = req.body || {};
  if (notesQuotaMb !== undefined && notesQuotaMb !== null
    && !(Number.isInteger(notesQuotaMb) && notesQuotaMb >= 0 && notesQuotaMb <= noteQuota.MAX_QUOTA_MB)) {
    return res.status(400).json({ error: 'invalid notes storage limit' });
  }

  let credentialReset = null;
  if (password !== undefined || authKey !== undefined || authSalt !== undefined) {
    // A split account's password never reaches the server: the admin's browser derives authKey with a
    // fresh salt. The shape must match the target's mode; the mode itself never changes here.
    const split = target.auth_mode === 'split';
    if (split ? password !== undefined : (authKey !== undefined || authSalt !== undefined)) {
      return res.status(400).json({
        error: split ? 'this account uses strengthened sign-in; reload the admin panel and try again' : 'this account signs in with a plain password',
      });
    }
    const next = split ? { authKey, authSalt } : { password };
    const problem = split ? splitAuth.splitKeyProblem(next) : splitAuth.credentialProblem(next);
    if (problem) return res.status(400).json({ error: problem });
    credentialReset = next;
  }

  if (displayName !== undefined) {
    const v = cleanDisplayName(displayName);
    if (!v) return res.status(400).json({ error: 'displayName cannot be empty' });
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(v, target.id);
  }
  if (bio !== undefined) {
    if (typeof bio !== 'string') return res.status(400).json({ error: 'bio must be a string' });
    db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(clipBio(bio), target.id);
    log.info(`${who(req.user)} edited the bio of ${who(target)}`);
  }
  if (email !== undefined) {
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'invalid email' });
    const taken = db.prepare('SELECT 1 FROM users WHERE email = ? COLLATE NOCASE AND id != ?').get(email, target.id);
    if (taken) return res.status(409).json({ error: 'email already taken' });
    db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, target.id);
  }
  if (credentialReset) {
    // Force re-login everywhere — the old password is no longer valid, and an admin-initiated
    // reset (compromised account, lost password) should invalidate any session an attacker held.
    accounts.inTransaction(() => {
      splitAuth.setCredential(target.id, credentialReset);
      destroyAllSessionsForUser(target.id);
    });
    pendingLogin.removeForUser(target.id);
    hub.disconnectUser(target.id);
    authAudit(target.id, target.passport_id, 'admin_reset', true, req, req.user.id);
    log.warn(`${who(req.user)} reset the password of ${who(target)}`);
  }
  if (notesQuotaMb !== undefined) {
    db.prepare('UPDATE users SET notes_quota_mb = ? WHERE id = ?').run(notesQuotaMb, target.id);
    log.info(`${who(req.user)} set the notes storage limit of ${who(target)} to ${notesQuotaMb === null ? 'the default' : `${notesQuotaMb} MB`}`);
  }
  if (isDisabled !== undefined) {
    const disabled = isDisabled ? 1 : 0;
    db.prepare('UPDATE users SET is_disabled = ? WHERE id = ?').run(disabled, target.id);
    if (disabled) {
      destroyAllSessionsForUser(target.id);
      hub.disconnectUser(target.id);
    }
    log.info(`${who(req.user)} ${disabled ? 'disabled' : 'enabled'} account ${who(target)}`);
  }
  syncTargetUser(target.id);
  res.json({ ok: true });
});

// Moderation: wipes a user's whole Notes space. The content is encrypted, so it cannot be reviewed first.
router.delete('/users/:id/notes', requireSitePerm(SITE_PERMISSIONS.SITE_ADMINISTRATOR), (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'user not found' });
  const deleted = noteQuota.purgeUser(target.id);
  log.warn(`${who(req.user)} deleted all notes of ${who(target)} (${deleted})`);
  res.json({ deleted });
});

router.post('/users/:id/avatar', requireSitePerm(SITE_PERMISSIONS.MANAGE_USERS), uploadUserAvatar.single('avatar'), (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'user not found' });
  if (!assertCanGrant(req, getSitePermissionBits(target.id))) {
    return res.status(403).json({ error: 'cannot modify a user with permissions you do not hold' });
  }
  if (!req.file) return res.status(400).json({ error: 'avatar file required (png/jpg/gif/webp, max 5MB)' });
  const rel = `/uploads/avatars/${req.file.filename}`;
  db.prepare('UPDATE users SET avatar_path = ? WHERE id = ?').run(rel, target.id);
  syncTargetUser(target.id);
  res.json({ avatarPath: rel });
});

router.delete('/servers/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const server = db.prepare('SELECT * FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  require('../lib/serverDeletion').deleteServerNow(server);
  log.info(`server ${server.id} deleted by admin ${req.user.id}`);
  res.json({ ok: true });
});

// Full overview for the Servers tab: who owns what, how big, and any pending timed deletion.
router.get('/servers-overview', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const rows = db.prepare(`
    SELECT s.id, s.name, s.icon_path, s.kind, s.visibility, s.created_at, s.delete_at, s.owner_id,
           u.username AS owner_username, u.display_name AS owner_display_name,
           (SELECT COUNT(*) FROM server_members m WHERE m.server_id = s.id) AS member_count,
           (SELECT COUNT(*) FROM channels c WHERE c.server_id = s.id) AS channel_count
    FROM servers s LEFT JOIN users u ON u.id = s.owner_id
    ORDER BY s.name COLLATE NOCASE ASC`).all();
  res.json({ servers: rows.map((r) => ({
    id: r.id, name: r.name, iconPath: r.icon_path, kind: r.kind, visibility: r.visibility, createdAt: r.created_at,
    deleteAt: r.delete_at, ownerId: r.owner_id, ownerName: r.owner_display_name || r.owner_username || '',
    memberCount: r.member_count, channelCount: r.channel_count,
  })) });
});

// Timed deletion: body { deleteAt: ISO date in the future } schedules, { deleteAt: null } cancels.
router.patch('/servers/:id/deletion', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const server = db.prepare('SELECT id, name FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const { deleteAt } = req.body || {};
  let value = null;
  if (deleteAt !== null) {
    const ms = typeof deleteAt === 'string' ? Date.parse(deleteAt) : NaN;
    if (!Number.isFinite(ms) || ms <= Date.now()) return res.status(400).json({ error: 'deleteAt must be a future date' });
    value = new Date(ms).toISOString();
  }
  db.prepare('UPDATE servers SET delete_at = ? WHERE id = ?').run(value, server.id);
  log.info(`server ${server.id} deletion ${value ? `scheduled for ${value}` : 'cancelled'} by admin ${req.user.id}`);
  res.json({ ok: true, deleteAt: value });
});

// Every server on the instance, for the Stickers tab's server picker — site staff managing
// stickers there need not be a member of (or have MANAGE_SERVER on) the server they're editing.
router.get('/servers', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const rows = db.prepare('SELECT id, name, icon_path FROM servers ORDER BY name COLLATE NOCASE ASC').all();
  res.json({ servers: rows.map((s) => ({ id: s.id, name: s.name, iconPath: s.icon_path })) });
});

router.get('/servers/:id/stickers', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const stickers = db.prepare('SELECT * FROM stickers WHERE server_id = ? ORDER BY name COLLATE NOCASE ASC').all(server.id);
  res.json({ stickers });
});

router.post('/servers/:id/stickers', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), uploadSticker.single('image'), (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const result = createSticker({ serverId: server.id, name: req.body?.name, description: req.body?.description, file: req.file, userId: req.user.id });
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  hub.broadcastToServer(server.id, { type: 'sticker_add', sticker: result.sticker });
  res.status(201).json({ sticker: result.sticker });
});

router.delete('/servers/:id/stickers/:stickerId', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const sticker = deleteSticker(Number(req.params.id), Number(req.params.stickerId));
  if (!sticker) return res.status(404).json({ error: 'not found' });
  hub.broadcastToServer(Number(req.params.id), { type: 'sticker_remove', serverId: Number(req.params.id), stickerId: sticker.id });
  res.json({ ok: true });
});

router.get('/servers/:id/sounds', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const sounds = db.prepare('SELECT * FROM sounds WHERE server_id = ? ORDER BY name COLLATE NOCASE ASC').all(server.id);
  res.json({ sounds });
});

router.post('/servers/:id/sounds', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), uploadSound.single('audio'), (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const result = createSound({ serverId: server.id, name: req.body?.name, emoji: req.body?.emoji, file: req.file, userId: req.user.id });
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  hub.broadcastToServer(server.id, { type: 'sound_add', sound: result.sound });
  res.status(201).json({ sound: result.sound });
});

router.delete('/servers/:id/sounds/:soundId', requireSitePerm(SITE_PERMISSIONS.MANAGE_ANY_SERVER), (req, res) => {
  const sound = deleteSound(Number(req.params.id), Number(req.params.soundId));
  if (!sound) return res.status(404).json({ error: 'not found' });
  hub.broadcastToServer(Number(req.params.id), { type: 'sound_remove', serverId: Number(req.params.id), soundId: sound.id });
  res.json({ ok: true });
});

// ---------------- data pruning (master admin — instance-wide, PRUNE_DATA) ----------------

router.get('/prune/servers', requireSitePerm(SITE_PERMISSIONS.PRUNE_DATA), (req, res) => {
  const rows = db.prepare('SELECT id, name FROM servers ORDER BY name COLLATE NOCASE ASC').all();
  res.json({ servers: rows });
});

router.get('/prune/servers/:id/channels', requireSitePerm(SITE_PERMISSIONS.PRUNE_DATA), (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ?').get(req.params.id);
  if (!server) return res.status(404).json({ error: 'server not found' });
  const channels = db.prepare('SELECT id, name, type FROM channels WHERE server_id = ? ORDER BY position ASC, id ASC').all(server.id);
  res.json({ channels });
});

// Sorted by total size (messages + attachments) so an admin freeing up space can find the biggest
// conversations without ever seeing who's in them beyond username, or any message content.
router.get('/prune/dms', requireSitePerm(SITE_PERMISSIONS.PRUNE_DATA), (req, res) => {
  const rows = db.prepare('SELECT * FROM dm_channels').all();
  const shaped = rows.map((dm) => {
    const participants = db.prepare(
      `SELECT u.username, u.display_name AS displayName FROM dm_members m JOIN users u ON u.id = m.user_id WHERE m.dm_channel_id = ?`
    ).all(dm.id);
    const sizeRow = db.prepare(
      `SELECT COUNT(*) AS messageCount,
              COALESCE(SUM(LENGTH(m.content)), 0) AS textBytes,
              COALESCE((SELECT SUM(a.size_bytes) FROM attachments a JOIN messages mm ON mm.id = a.message_id WHERE mm.scope_type = 'dm' AND mm.scope_id = ?), 0) AS attachmentBytes
         FROM messages m WHERE m.scope_type = 'dm' AND m.scope_id = ?`
    ).get(dm.id, dm.id);
    const lastActivity = db.prepare("SELECT MAX(created_at) AS t FROM messages WHERE scope_type = 'dm' AND scope_id = ?").get(dm.id).t;
    return {
      id: dm.id,
      isGroup: !!dm.is_group,
      name: dm.name,
      participants,
      messageCount: sizeRow.messageCount,
      sizeBytes: sizeRow.textBytes + sizeRow.attachmentBytes,
      lastActivity,
    };
  }).sort((a, b) => b.sizeBytes - a.sizeBytes);
  res.json({ conversations: shaped });
});

function parsePruneBody(body) {
  if (!body?.cutoff || Number.isNaN(new Date(body.cutoff).getTime())) return { error: 'a valid cutoff date is required' };
  const cutoffAt = new Date(body.cutoff).toISOString();
  const scopeKind = body.scopeKind;
  const purgeAttachments = !!body.purgeAttachments;
  if (scopeKind === 'channels') {
    const ids = Array.isArray(body.channelIds) ? body.channelIds.map(Number).filter(Number.isInteger) : [];
    if (!ids.length) return { error: 'at least one channel is required' };
    return { scopeKind, ids, cutoffAt, purgeAttachments };
  }
  if (scopeKind === 'dm') {
    const dmId = Number(body.dmChannelId);
    if (!Number.isInteger(dmId)) return { error: 'dmChannelId is required' };
    return { scopeKind, ids: [dmId], cutoffAt, purgeAttachments };
  }
  return { error: 'scopeKind must be "channels" or "dm"' };
}

router.post('/prune/preview', requireSitePerm(SITE_PERMISSIONS.PRUNE_DATA), (req, res) => {
  const parsed = parsePruneBody(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const pairs = prune.resolveScopePairs(parsed.scopeKind, parsed.ids);
  res.json(prune.previewPrune(pairs, parsed.cutoffAt, parsed.purgeAttachments));
});

router.post('/prune/execute', requireSitePerm(SITE_PERMISSIONS.PRUNE_DATA), (req, res) => {
  const parsed = parsePruneBody(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const notify = req.body?.notify === 'grace' ? 'grace' : 'immediate';

  let serverId = null;
  if (parsed.scopeKind === 'channels') {
    const rows = db.prepare(`SELECT DISTINCT server_id FROM channels WHERE id IN (${parsed.ids.map(() => '?').join(',')})`).all(...parsed.ids);
    if (rows.length !== 1) return res.status(400).json({ error: 'channels must all belong to the same server' });
    serverId = rows[0].server_id;
  }

  const result = prune.executePrune({ ...parsed, notify, requestedBy: req.user.id, serverId });
  if (serverId) {
    logAudit(serverId, req.user.id, notify === 'grace' ? 'data_prune_scheduled' : 'data_prune', 'channels', null,
      { channelIds: parsed.ids, cutoff: parsed.cutoffAt });
  }
  res.json(result);
});

function shapeReportedMessage(message) {
  return { id: message.id, content: require('../lib/atRest').open(message.content), createdAt: message.created_at };
}

function shapeReport(r) {
  const reporter = r.reporter_id ? db.prepare('SELECT * FROM users WHERE id = ?').get(r.reporter_id) : null;
  const reported = db.prepare('SELECT * FROM users WHERE id = ?').get(r.reported_user_id);
  const message = r.message_id ? db.prepare('SELECT * FROM messages WHERE id = ?').get(r.message_id) : null;
  return {
    id: r.id,
    reporter: reporter ? toPublicUser(reporter, {}) : null, // null = the reporting account was since deleted
    reportedUser: toPublicUser(reported, {}),
    reason: r.reason,
    details: r.details,
    message: message ? shapeReportedMessage(message) : null,
    status: r.status,
    adminNotes: r.admin_notes || '',
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    updatedAt: r.updated_at || null,
  };
}

const REPORT_STATUSES = ['open', 'resolved', 'dismissed'];
const MAX_NOTES = 4000;

router.get('/reports', requireSitePerm(SITE_PERMISSIONS.MANAGE_REPORTS), (req, res) => {
  const where = [];
  const params = [];
  if (REPORT_STATUSES.includes(req.query.status)) { where.push('status = ?'); params.push(req.query.status); }
  const userId = Number(req.query.userId);
  if (Number.isInteger(userId) && userId > 0) { where.push('reported_user_id = ?'); params.push(userId); }
  const rows = db.prepare(`SELECT * FROM reports ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC LIMIT 1000`).all(...params);
  res.json({ reports: rows.map(shapeReport) });
});

// Pending reports stay editable (notes, reason, status). Closing records who and when; reopening clears it.
router.patch('/reports/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_REPORTS), (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'report not found' });
  const { status, adminNotes, reason } = req.body || {};
  const sets = [];
  const params = [];
  if (status !== undefined) {
    if (!REPORT_STATUSES.includes(status)) return res.status(400).json({ error: 'status must be open, resolved or dismissed' });
    sets.push('status = ?');
    params.push(status);
    if (status === 'open') sets.push('resolved_at = NULL', 'resolved_by = NULL');
    else { sets.push("resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", 'resolved_by = ?'); params.push(req.user.id); }
  }
  if (adminNotes !== undefined) {
    if (typeof adminNotes !== 'string') return res.status(400).json({ error: 'adminNotes must be text' });
    sets.push('admin_notes = ?');
    params.push(adminNotes.slice(0, MAX_NOTES));
  }
  if (reason !== undefined) {
    if (!['spam', 'harassment', 'other'].includes(reason)) return res.status(400).json({ error: 'invalid reason' });
    sets.push('reason = ?');
    params.push(reason);
  }
  if (!sets.length) return res.status(400).json({ error: 'nothing to update' });
  sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')", 'updated_by = ?');
  params.push(req.user.id, report.id);
  db.prepare(`UPDATE reports SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ report: shapeReport(db.prepare('SELECT * FROM reports WHERE id = ?').get(report.id)) });
});

// Only closed (resolved or rejected) reports can be deleted; a pending one is still a case to work.
router.delete('/reports/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_REPORTS), (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'report not found' });
  if (report.status === 'open') return res.status(409).json({ error: 'resolve or reject the report before deleting it' });
  db.prepare('DELETE FROM reports WHERE id = ?').run(report.id);
  res.json({ ok: true });
});

// Clears every closed report, optionally just one reported user's. Pending reports are never touched.
router.delete('/reports', requireSitePerm(SITE_PERMISSIONS.MANAGE_REPORTS), (req, res) => {
  const userId = Number(req.query.userId);
  const info = Number.isInteger(userId) && userId > 0
    ? db.prepare("DELETE FROM reports WHERE status != 'open' AND reported_user_id = ?").run(userId)
    : db.prepare("DELETE FROM reports WHERE status != 'open'").run();
  res.json({ deleted: info.changes });
});

router.get('/site-roles', (req, res) => {
  const roles = db.prepare('SELECT * FROM site_roles ORDER BY position DESC').all();
  res.json({ roles });
});

router.post('/site-roles', requireSitePerm(SITE_PERMISSIONS.MANAGE_SITE_ROLES), (req, res) => {
  const { name, color } = req.body || {};
  if (typeof name !== 'string') return res.status(400).json({ error: 'name required' });
  const cleanName = singleLine(name, 50);
  if (!cleanName) return res.status(400).json({ error: 'name required' });
  if (color !== undefined && !(typeof color === 'string' && HEX_COLOR_RE.test(color))) {
    return res.status(400).json({ error: 'color must be #rrggbb' });
  }
  const maxPos = db.prepare('SELECT MAX(position) AS m FROM site_roles').get().m || 0;
  const info = db.prepare('INSERT INTO site_roles (name, color, position) VALUES (?, ?, ?)')
    .run(cleanName, color || '#99aab5', maxPos + 1);
  log.info(`${who(req.user)} created site role "${cleanName}" (id ${info.lastInsertRowid})`);
  res.status(201).json({ role: db.prepare('SELECT * FROM site_roles WHERE id = ?').get(info.lastInsertRowid) });
});

router.patch('/site-roles/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_SITE_ROLES), (req, res) => {
  const role = db.prepare('SELECT * FROM site_roles WHERE id = ?').get(req.params.id);
  if (!role) return res.status(404).json({ error: 'role not found' });
  const { name, color, permissions, position } = req.body || {};

  if (!assertCanGrant(req, role.permissions)) {
    return res.status(403).json({ error: 'cannot edit a site role with permissions you do not hold' });
  }
  if (permissions !== undefined) {
    const next = Number(permissions) || 0;
    if (!assertCanGrant(req, next)) {
      return res.status(403).json({ error: 'cannot grant site permissions you do not hold' });
    }
  }
  if (color !== undefined && !(typeof color === 'string' && HEX_COLOR_RE.test(color))) {
    return res.status(400).json({ error: 'color must be #rrggbb' });
  }

  const updates = []; const params = [];
  if (name !== undefined) { updates.push('name = ?'); params.push(singleLine(name, 50)); }
  if (color !== undefined) { updates.push('color = ?'); params.push(String(color)); }
  if (permissions !== undefined) { updates.push('permissions = ?'); params.push(Number(permissions) || 0); }
  if (position !== undefined) { updates.push('position = ?'); params.push(Number(position) || 0); }
  if (updates.length) {
    params.push(role.id);
    db.prepare(`UPDATE site_roles SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    log.info(`${who(req.user)} edited site role "${role.name}" (id ${role.id}): ${[name !== undefined && 'name', color !== undefined && 'color', permissions !== undefined && 'permissions', position !== undefined && 'position'].filter(Boolean).join(', ')}`);
  }
  res.json({ role: db.prepare('SELECT * FROM site_roles WHERE id = ?').get(role.id) });
});

router.delete('/site-roles/:id', requireSitePerm(SITE_PERMISSIONS.MANAGE_SITE_ROLES), (req, res) => {
  const role = db.prepare('SELECT * FROM site_roles WHERE id = ?').get(req.params.id);
  if (!role) return res.status(404).json({ error: 'role not found' });
  if (!assertCanGrant(req, role.permissions)) {
    return res.status(403).json({ error: 'cannot delete a role with permissions you do not hold' });
  }
  const stillAssigned = db.prepare('SELECT COUNT(*) AS c FROM user_site_roles WHERE role_id = ?').get(role.id).c;
  if (stillAssigned > 0) {
    return res.status(409).json({ error: 'unassign this role from every user before deleting it (prevents accidental admin lockout)' });
  }
  db.prepare('DELETE FROM site_roles WHERE id = ?').run(role.id);
  log.info(`${who(req.user)} deleted site role "${role.name}" (id ${role.id})`);
  res.json({ ok: true });
});

router.put('/users/:id/site-roles/:roleId', requireSitePerm(SITE_PERMISSIONS.MANAGE_SITE_ROLES), (req, res) => {
  const role = db.prepare('SELECT * FROM site_roles WHERE id = ?').get(req.params.roleId);
  if (!role) return res.status(404).json({ error: 'role not found' });
  if (!assertCanGrant(req, role.permissions)) {
    return res.status(403).json({ error: 'cannot grant site permissions you do not hold' });
  }
  db.prepare('INSERT OR IGNORE INTO user_site_roles (user_id, role_id) VALUES (?, ?)')
    .run(req.params.id, req.params.roleId);
  log.info(`${who(req.user)} gave site role "${role.name}" to user id ${req.params.id}`);
  res.json({ ok: true });
});

router.delete('/users/:id/site-roles/:roleId', requireSitePerm(SITE_PERMISSIONS.MANAGE_SITE_ROLES), (req, res) => {
  const role = db.prepare('SELECT * FROM site_roles WHERE id = ?').get(req.params.roleId);
  if (!role) return res.status(404).json({ error: 'role not found' });
  if (!assertCanGrant(req, role.permissions)) {
    return res.status(403).json({ error: 'cannot remove a site role with permissions you do not hold' });
  }
  db.prepare('DELETE FROM user_site_roles WHERE user_id = ? AND role_id = ?').run(req.params.id, req.params.roleId);
  log.info(`${who(req.user)} removed site role "${role.name}" from user id ${req.params.id}`);
  res.json({ ok: true });
});

module.exports = router;
