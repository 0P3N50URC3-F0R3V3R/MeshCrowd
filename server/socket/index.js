'use strict';

const { WebSocketServer } = require('ws');
const { db } = require('../db');
const { getSession } = require('../lib/session');
const { parseCookies } = require('../middleware/auth');
const { load: loadConfig } = require('../lib/config');
const { canAccessChannel, getChannelPermissionBits, isPendingMember } = require('../lib/channelAccess');
const { PERMISSIONS, has } = require('../lib/permissions');
const { toPublicUser } = require('../lib/publicUser');
const hub = require('./hub');
const guard = require('../lib/security/guard');
const voice = require('./voice');
const stage = require('./stage');
const sfuSocket = require('./sfu');
const whiteboard = require('../lib/whiteboard');
const { isAllowedWsOrigin } = require('../lib/wsOrigin');
const { isInvisible } = require('../lib/invisible');
const { voiceChannelInfoFor } = require('../lib/friends');

function getChannel(id) {
  return db.prepare('SELECT * FROM channels WHERE id = ?').get(id);
}

const { dmRoomKey } = voice;
const wsLog = require('../lib/logger').scoped('ws');

// userId -> the socket whose voice_join put the user in their current room. A user can hold
// several sockets (tabs, devices); only closing this one may end the call.
const voiceSockets = new Map();

function releaseVoiceSocket(userId, ws) {
  if (voiceSockets.get(userId) === ws) voiceSockets.delete(userId);
}

// The joining socket closed while an SFU join was still opening the room; its close handler
// could not drop the membership yet, so it is dropped here instead of leaving a ghost. When
// another live socket holds the user's call, that membership is theirs and is kept.
function dropClosedJoin(roomKey, userId, ws) {
  const holder = voiceSockets.get(userId);
  if (holder && holder !== ws) return false;
  voice.leave(roomKey, userId);
  sfuSocket.left([roomKey], userId);
  return true;
}

function isDmMember(dmChannelId, userId) {
  return !!db.prepare('SELECT 1 FROM dm_members WHERE dm_channel_id = ? AND user_id = ?').get(dmChannelId, userId);
}

// Invite-only: only current DM members ever see this, never broadcast to friends/member lists
// like broadcastFriendVoiceActivity does for server voice channels — a DM call must not leak
// presence to anyone outside the conversation.
function broadcastDmVoiceState(dmChannelId) {
  const participants = voice.participants(dmRoomKey(dmChannelId)).map((userId) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return user ? toPublicUser(user, {}) : null;
  }).filter(Boolean);
  hub.broadcastToDm(dmChannelId, { type: 'voice_state', dmChannelId, participants, mode: sfuSocket.roomMode(dmRoomKey(dmChannelId)) });
}

function broadcastVoiceState(channel) {
  const participants = voice.participants(channel.id).map((userId) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return user ? { ...toPublicUser(user, {}), mutedByMod: voice.isForceMuted(channel.id, userId) } : null;
  }).filter(Boolean);
  hub.broadcastToChannel(channel, { type: 'voice_state', channelId: channel.id, participants, mode: sfuSocket.roomMode(channel.id) });
}

// Sent only to people actually in the room (not every channel viewer, unlike broadcastVoiceState)
// — the speaker/raised-hand roster is meaningless to someone not on the call.
function broadcastStageState(channel) {
  hub.notifyUserIds(voice.participants(channel.id), { type: 'stage_state', channelId: channel.id, ...stage.getState(channel.id) });
}

// Powers the "friends in voice" activity feed — narrower than broadcastVoiceState (friends only,
// not everyone who can see the channel) and carries the server name too, since a friend viewing
// their own activity feed isn't necessarily a member of that server.
function broadcastFriendVoiceActivity(userId, channel) {
  if (!channel) return hub.broadcastToFriends(userId, { type: 'friend_voice', userId, channel: null });
  hub.broadcastToFriends(userId, (friendId) => ({ type: 'friend_voice', userId, channel: voiceChannelInfoFor(friendId, channel) }));
}

function whiteboardCtx(channel, userId) {
  const isStage = channel.type === 'stage';
  const flags = {
    isStage,
    isSpeaker: isStage && stage.isSpeaker(channel.id, userId),
    canManage: has(getChannelPermissionBits(channel, userId), PERMISSIONS.MANAGE_CHANNELS),
  };
  return { participant: voice.isParticipant(channel.id, userId), canDraw: whiteboard.canDraw(flags), canClear: whiteboard.canClear(flags) };
}

function sendWhiteboardState(channel, userId) {
  const strokes = whiteboard.snapshot(channel.id, whiteboardCtx(channel, userId));
  if (strokes) hub.notifyUser(userId, { type: 'wb_state', channelId: channel.id, strokes });
}

// An emptied room starts its next session clean: no whiteboard, and no stage speaker or raised
// hand left over from someone whose socket dropped (they would rejoin as a speaker much later).
function dropRoomStateIfEmpty(channelId) {
  if (voice.participants(channelId).length > 0) return;
  whiteboard.dropBoard(channelId);
  stage.reset(channelId);
}

// Leaving a DM conversation (or the group being deleted) ends the user's part in its call too:
// they could no longer send voice_leave for it (membership is checked) and would keep hearing it.
function dropFromDmCall(dmChannelId, userIds) {
  const roomKey = dmRoomKey(dmChannelId);
  const gone = userIds.filter((uid) => voice.isParticipant(roomKey, uid));
  if (!gone.length) return;
  for (const uid of gone) {
    voiceSockets.delete(uid);
    voice.leave(roomKey, uid);
    sfuSocket.left([roomKey], uid);
    hub.notifyUser(uid, { type: 'voice_join_denied', dmChannelId, reason: 'cancelled' });
  }
  broadcastDmVoiceState(dmChannelId);
}

// Access to a server voice room can end mid-call: kicked, banned, left the server, a role or
// channel permission change, the channel or the whole server deleted. Re-checks the rooms of that
// server (and rooms whose channel is gone) and drops whoever may no longer be there, like a leave.
function revalidateVoiceAccess(serverId) {
  for (const roomKey of voice.roomKeys()) {
    if (typeof roomKey !== 'number') continue;
    const channel = getChannel(roomKey);
    if (channel && channel.server_id !== serverId) continue;
    const gone = voice.participants(roomKey).filter((uid) => !channel || (channel.type !== 'voice' && channel.type !== 'stage')
      || !canAccessChannel(channel, uid, PERMISSIONS.VIEW_CHANNEL) || isPendingMember(channel.server_id, uid));
    if (!gone.length) continue;
    for (const uid of gone) {
      voiceSockets.delete(uid);
      voice.leave(roomKey, uid);
      sfuSocket.left([roomKey], uid);
      if (channel?.type === 'stage') stage.onLeave(roomKey, uid);
      hub.notifyUser(uid, { type: 'voice_join_denied', channelId: roomKey, reason: 'no_access' });
      broadcastFriendVoiceActivity(uid, null);
    }
    if (channel?.type === 'stage') broadcastStageState(channel);
    if (channel) broadcastVoiceState(channel);
    dropRoomStateIfEmpty(roomKey);
  }
}

// A server's new owner must not stay silenced: nobody is shown a button to unmute themselves.
function liftForceMutes(serverId, userId) {
  for (const { id } of db.prepare("SELECT id FROM channels WHERE server_id = ? AND type IN ('voice', 'stage')").all(serverId)) {
    if (!voice.isForceMuted(id, userId)) continue;
    const channel = getChannel(id);
    voice.forceUnmute(id, userId);
    sfuSocket.syncMute(id, userId);
    broadcastVoiceState(channel);
  }
}

function broadcastRoomState(roomKey) {
  if (typeof roomKey === 'string' && roomKey.startsWith('dm:')) {
    broadcastDmVoiceState(Number(roomKey.slice(3)));
    return null;
  }
  const channel = getChannel(roomKey);
  if (channel) broadcastVoiceState(channel);
  return channel;
}

const MAX_WS_PAYLOAD = 2 * 1024 * 1024;
let evictCleanupMs = 20_000;

// A reset room normally refills within seconds as clients rejoin. Whatever nobody came back to is
// cleaned up like a normal last leave: the whiteboard is dropped and friends stop seeing the call.
sfuSocket.onEvicted((roomKey, userIds) => {
  for (const uid of userIds) voiceSockets.delete(uid);
  const channel = broadcastRoomState(roomKey);
  if (!channel) return;
  const timer = setTimeout(() => {
    dropRoomStateIfEmpty(channel.id);
    // Friends only ever see server voice channels, so a user now in a DM call is cleared too.
    const active = voice.activeChannelFor(userIds);
    const inChannel = (uid) => active.has(uid) && !String(active.get(uid)).startsWith('dm:');
    for (const uid of userIds) if (!inChannel(uid)) broadcastFriendVoiceActivity(uid, null);
  }, evictCleanupMs);
  timer.unref?.();
});

function denyJoin(ws, scope, reason) {
  if (ws.readyState !== ws.OPEN) return;
  ws.send(JSON.stringify({ type: 'voice_join_denied', ...scope, ...(reason ? { reason } : {}) }));
}

// The user joined this call from another tab or device. The socket that held it has lost its
// server-side peer, so its client is told to end the call quietly instead of retrying (and taking
// the call back) or sending a voice_leave that would end the call for the new tab too.
function handOverCall(userId, ws, scope) {
  const prev = voiceSockets.get(userId);
  voiceSockets.set(userId, ws);
  if (prev && prev !== ws) denyJoin(prev, scope, 'moved');
}

function attach(httpServer) {
  // Client messages are small (signalling, SFU requests capped at 64 KB of data, whiteboard strokes
  // of at most 64 points); chat and uploads go over HTTP. ws closes a larger frame with 1009.
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_PAYLOAD });
  const config = loadConfig();

  httpServer.on('upgrade', (req, socket, head) => {
    if (guard.isUpgradeBlocked(req, config.trustProxy)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    if (!req.url || !req.url.startsWith('/ws')) {
      socket.destroy();
      return;
    }
    if (!isAllowedWsOrigin(req, config)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const cookies = parseCookies(req);
    const session = getSession(cookies.dismesh_session);
    if (!session) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
    if (!user || user.is_disabled) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.sessionToken = session.token;
      wss.emit('connection', ws, req, user);
    });
  });

  wss.on('connection', (ws, req, user) => {
    hub.registerConnection(user.id, ws);
    // The user's chosen status preference doesn't change here — only whether they're reachable
    // at all does, and that flips effectiveStatus() in lib/publicUser.js. Broadcast so viewers
    // pick up the change (e.g. offline -> whatever they had set before disconnecting).
    hub.broadcastPresence(user.id);
    // broadcastPresence only notifies friends/server-mates, never the connecting user themself —
    // without this, a client's own status dot stays stuck at whatever the login/register HTTP
    // response computed (always "offline", since that request necessarily ran before this
    // connection existed) until the page is reloaded.
    hub.notifyUser(user.id, { type: 'presence', user: toPublicUser(user, { viewerIsSelf: true }) });

    // ws closes the socket itself (e.g. 1009 for an oversize frame); without a listener the 'error'
    // event would be an uncaught exception that takes the server down.
    ws.on('error', (err) => wsLog.debug(`socket error for user ${user.id}: ${err.message}`));

    const handleClientMessage = (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }

      if (msg.type === 'typing' && msg.scopeType && msg.scopeId) {
        if (isInvisible(user.id)) return;
        const payload = { type: 'typing', scopeType: msg.scopeType, scopeId: msg.scopeId, userId: user.id };
        if (msg.scopeType === 'dm') {
          const isMember = db.prepare('SELECT 1 FROM dm_members WHERE dm_channel_id = ? AND user_id = ?')
            .get(msg.scopeId, user.id);
          if (isMember) hub.broadcastToDm(msg.scopeId, payload);
        } else if (msg.scopeType === 'channel') {
          const channel = getChannel(msg.scopeId);
          if (channel && canAccessChannel(channel, user.id, PERMISSIONS.SEND_MESSAGES)) {
            hub.broadcastToChannel(channel, payload);
          }
        } else if (msg.scopeType === 'thread') {
          const thread = db.prepare('SELECT channel_id FROM threads WHERE id = ?').get(msg.scopeId);
          const channel = thread && getChannel(thread.channel_id);
          if (channel && canAccessChannel(channel, user.id, PERMISSIONS.SEND_MESSAGES)) {
            hub.broadcastToChannel(channel, payload);
          }
        }
        return;
      }

      if (msg.type === 'voice_join' && msg.dmChannelId) {
        if (!isDmMember(msg.dmChannelId, user.id)) return;
        if (isInvisible(user.id)) { ws.send(JSON.stringify({ type: 'voice_join_denied', dmChannelId: msg.dmChannelId, reason: 'invisible' })); return; }
        const roomKey = dmRoomKey(msg.dmChannelId);
        const wasEmpty = voice.participants(roomKey).length === 0;
        sfuSocket.join(roomKey, user.id, { sfu: msg.sfu === true, isOpen: () => ws.readyState === ws.OPEN }).then((res) => {
          if (!res.ok) { denyJoin(ws, { dmChannelId: msg.dmChannelId }, res.silent ? 'cancelled' : res.reason); return; }
          if (ws.readyState !== ws.OPEN) {
            if (dropClosedJoin(roomKey, user.id, ws)) broadcastDmVoiceState(msg.dmChannelId);
            return;
          }
          handOverCall(user.id, ws, { dmChannelId: msg.dmChannelId });
          broadcastDmVoiceState(msg.dmChannelId);
          // Ring every other DM member the first time this call goes from empty to non-empty —
          // not on every subsequent joiner, so a group DM doesn't re-ring people already on the call.
          if (wasEmpty) {
            const others = db.prepare('SELECT user_id FROM dm_members WHERE dm_channel_id = ? AND user_id != ?')
              .all(msg.dmChannelId, user.id);
            for (const m of others) {
              if (isInvisible(m.user_id)) continue;
              hub.notifyUser(m.user_id, { type: 'voice_ring', dmChannelId: msg.dmChannelId, fromUser: toPublicUser(user, {}) });
            }
          }
        });
        return;
      }

      if (msg.type === 'voice_join' && msg.channelId) {
        const channel = getChannel(msg.channelId);
        if (!channel || (channel.type !== 'voice' && channel.type !== 'stage')) return;
        if (!canAccessChannel(channel, user.id, PERMISSIONS.VIEW_CHANNEL)) return;
        if (isPendingMember(channel.server_id, user.id)) return;
        if (isInvisible(user.id)) { ws.send(JSON.stringify({ type: 'voice_join_denied', channelId: channel.id, reason: 'invisible' })); return; }
        sfuSocket.join(channel.id, user.id, { sfu: msg.sfu === true, stage: channel.type === 'stage', isOpen: () => ws.readyState === ws.OPEN }).then((res) => {
          if (!res.ok) { denyJoin(ws, { channelId: channel.id }, res.silent ? 'cancelled' : res.reason); return; }
          if (ws.readyState !== ws.OPEN) {
            if (dropClosedJoin(channel.id, user.id, ws)) {
              broadcastVoiceState(channel);
              dropRoomStateIfEmpty(channel.id);
            }
            return;
          }
          handOverCall(user.id, ws, { channelId: channel.id });
          if (channel.type === 'stage') {
            const canManageChannel = has(getChannelPermissionBits(channel, user.id), PERMISSIONS.MANAGE_CHANNELS);
            stage.onJoin(channel.id, user.id, canManageChannel);
            broadcastStageState(channel);
          }
          broadcastVoiceState(channel);
          sendWhiteboardState(channel, user.id);
          broadcastFriendVoiceActivity(user.id, channel);
        });
        return;
      }

      if (msg.type === 'voice_leave' && msg.dmChannelId) {
        if (!isDmMember(msg.dmChannelId, user.id) && !voice.isParticipant(dmRoomKey(msg.dmChannelId), user.id)) return;
        releaseVoiceSocket(user.id, ws);
        voice.leave(dmRoomKey(msg.dmChannelId), user.id);
        sfuSocket.left([dmRoomKey(msg.dmChannelId)], user.id);
        broadcastDmVoiceState(msg.dmChannelId);
        return;
      }

      if (msg.type === 'voice_leave' && msg.channelId) {
        const channel = getChannel(msg.channelId);
        if (!channel) return;
        releaseVoiceSocket(user.id, ws);
        voice.leave(channel.id, user.id);
        sfuSocket.left([channel.id], user.id);
        if (channel.type === 'stage') {
          stage.onLeave(channel.id, user.id);
          broadcastStageState(channel);
        }
        broadcastVoiceState(channel);
        dropRoomStateIfEmpty(channel.id);
        broadcastFriendVoiceActivity(user.id, null);
        return;
      }

      // Shared whiteboard for voice/stage rooms (server/lib/whiteboard.js owns validation, limits
      // and the in-memory board). Permissions are recomputed from live voice/stage state on every
      // message; only people currently in the room ever receive strokes.
      if ((msg.type === 'wb_stroke' || msg.type === 'wb_clear' || msg.type === 'wb_sync') && msg.channelId) {
        const channel = getChannel(msg.channelId);
        if (!channel || (channel.type !== 'voice' && channel.type !== 'stage')) return;
        const ctx = whiteboardCtx(channel, user.id);
        if (msg.type === 'wb_sync') { sendWhiteboardState(channel, user.id); return; }
        const others = voice.participants(channel.id).filter((id) => id !== user.id);
        if (msg.type === 'wb_stroke') {
          const res = whiteboard.applyStroke(channel.id, user.id, msg, ctx);
          if (res.ok) hub.notifyUserIds(others, { type: 'wb_stroke', channelId: channel.id, ...res.payload });
          else if (res.reason === 'forbidden') sendWhiteboardState(channel, user.id);
          return;
        }
        const res = whiteboard.applyClear(channel.id, user.id, ctx);
        if (res.ok) hub.notifyUserIds(voice.participants(channel.id), { type: 'wb_clear', channelId: channel.id, userId: user.id });
        return;
      }

      // Stage channels: speaker/audience + raise-hand, layered on top of the same voice room a
      // regular voice channel uses — see server/socket/stage.js. Any of these silently no-ops if
      // the sender isn't actually a participant (join already required VIEW_CHANNEL, same
      // "both sides must be a registered room participant" pattern voice_signal below uses).
      if (msg.type === 'stage_raise_hand' && msg.channelId) {
        const channel = getChannel(msg.channelId);
        if (!channel || channel.type !== 'stage') return;
        if (!voice.isParticipant(channel.id, user.id)) return;
        if (stage.isSpeaker(channel.id, user.id)) return; // already a speaker, raising a hand is meaningless
        stage.raiseHand(channel.id, user.id, !!msg.raised);
        broadcastStageState(channel);
        return;
      }

      if (msg.type === 'stage_invite_speaker' && msg.channelId && msg.userId) {
        const channel = getChannel(msg.channelId);
        if (!channel || channel.type !== 'stage') return;
        // Any current speaker may invite someone else up — same as Discord, not moderator-only.
        if (!stage.isSpeaker(channel.id, user.id)) return;
        if (!voice.isParticipant(channel.id, msg.userId)) return;
        stage.inviteSpeaker(channel.id, msg.userId);
        sfuSocket.syncMute(channel.id, msg.userId);
        broadcastStageState(channel);
        return;
      }

      if (msg.type === 'stage_move_to_audience' && msg.channelId && msg.userId) {
        const channel = getChannel(msg.channelId);
        if (!channel || channel.type !== 'stage') return;
        // Stepping yourself down is always allowed; moving someone else requires Manage Channels
        // (otherwise any co-speaker could silence another speaker they don't like).
        const isSelf = msg.userId === user.id;
        const canManageChannel = has(getChannelPermissionBits(channel, user.id), PERMISSIONS.MANAGE_CHANNELS);
        if (!isSelf && !canManageChannel) return;
        if (!voice.isParticipant(channel.id, msg.userId)) return;
        stage.moveToAudience(channel.id, msg.userId);
        sfuSocket.syncMute(channel.id, msg.userId);
        broadcastStageState(channel);
        return;
      }

      // "Complete" mute for a server voice channel (never DMs, which have no role/permission
      // system to gate this with) - requires MODERATE_MEMBERS, same permission channel slowmode
      // and member timeouts already use. There's no central mixer to actually silence someone
      // else's outgoing audio, so this works the same way Discord's own server-mute does under
      // the hood: broadcastVoiceState tells the target's own client to stop sending (see
      // voice.js's forceMuted and the client's applyRoster), enforced there, not here. SFU rooms
      // additionally pause the target's audio producer server-side (socket/sfu.js syncMute).
      if ((msg.type === 'voice_force_mute' || msg.type === 'voice_force_unmute') && msg.channelId && msg.userId) {
        const channel = getChannel(msg.channelId);
        if (!channel || (channel.type !== 'voice' && channel.type !== 'stage')) return;
        if (!has(getChannelPermissionBits(channel, user.id), PERMISSIONS.MODERATE_MEMBERS)) return;
        if (!voice.isParticipant(channel.id, msg.userId)) return;
        if (msg.type === 'voice_force_mute' && db.prepare('SELECT owner_id FROM servers WHERE id = ?').get(channel.server_id).owner_id === msg.userId) return;
        if (msg.type === 'voice_force_mute') voice.forceMute(channel.id, msg.userId);
        else voice.forceUnmute(channel.id, msg.userId);
        sfuSocket.syncMute(channel.id, msg.userId);
        broadcastVoiceState(channel);
        return;
      }

      // Soundboard — played locally by every client currently in the voice room (including the
      // sender, which hears its own broadcast echo rather than playing optimistically) since
      // there's no central mixer to inject the clip into anyone's outgoing WebRTC track. DM/group
      // calls don't get a soundboard (sounds are server-scoped, DMs have no server).
      if (msg.type === 'voice_soundboard_play' && msg.channelId && msg.soundId) {
        const channel = getChannel(msg.channelId);
        // Stage channels are a voice room too (see voice_join above) — the client already shows
        // this button there with no isStage gate, so the server needs to accept it or the button
        // silently does nothing in a stage channel.
        if (!channel || (channel.type !== 'voice' && channel.type !== 'stage')) return;
        if (!voice.isParticipant(channel.id, user.id)) return;
        const sound = db.prepare('SELECT * FROM sounds WHERE id = ? AND server_id = ?').get(Number(msg.soundId), channel.server_id);
        if (!sound) return;
        hub.notifyUserIds(voice.participants(channel.id), {
          type: 'voice_soundboard_play',
          channelId: channel.id,
          sound: { id: sound.id, name: sound.name, audioPath: sound.audio_path },
          playedBy: toPublicUser(user, {}),
        });
        return;
      }

      if (msg.type === 'sfu_request') {
        sfuSocket.handleSfuRequest(user, msg, (reply) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(reply)); });
        return;
      }

      if (msg.type === 'voice_signal' && msg.toUserId && msg.signal && (msg.channelId || msg.dmChannelId)) {
        // Both parties must currently be registered participants of that voice room — this is
        // the permission check (join already required VIEW_CHANNEL/DM membership), and it stops a
        // client from relaying WebRTC signalling to an arbitrary user via a forged id.
        const roomKey = msg.dmChannelId ? dmRoomKey(msg.dmChannelId) : msg.channelId;
        if (!voice.isParticipant(roomKey, user.id)) return;
        if (!voice.isParticipant(roomKey, msg.toUserId)) return;
        hub.notifyUser(msg.toUserId, {
          type: 'voice_signal', channelId: msg.channelId, dmChannelId: msg.dmChannelId, fromUserId: user.id, signal: msg.signal,
        });
      }
    };

    // A client-supplied id of the wrong type makes the DB driver throw; that must never reach the process-level exit handler.
    ws.on('message', (raw) => {
      try { handleClientMessage(raw); } catch (err) { wsLog.debug(`dropped malformed message from user ${user.id}: ${err.message}`); }
    });

    ws.on('close', () => {
      hub.unregisterConnection(user.id, ws);
      if (!hub.isOnline(user.id)) hub.broadcastPresence(user.id);

      const holder = voiceSockets.get(user.id);
      if (holder && holder !== ws) return;
      voiceSockets.delete(user.id);
      const affectedRooms = voice.leaveAll(user.id);
      sfuSocket.left(affectedRooms, user.id);
      let leftServerVoiceChannel = false;
      for (const roomKey of affectedRooms) {
        const channel = broadcastRoomState(roomKey);
        if (channel) { dropRoomStateIfEmpty(channel.id); leftServerVoiceChannel = true; }
      }
      if (leftServerVoiceChannel) broadcastFriendVoiceActivity(user.id, null);
    });
  });

  return wss;
}

module.exports = { attach, broadcastVoiceState, broadcastDmVoiceState, dropFromDmCall, revalidateVoiceAccess, liftForceMutes, setEvictCleanupMs: (ms) => { evictCleanupMs = ms; } };
