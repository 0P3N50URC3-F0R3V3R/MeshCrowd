import { api } from '../../js/api.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml, toast } from '../../js/utils.js';
import { state, nameFor } from '../../js/state.js';
import { nav } from '../router.js';
import { handleError } from '../lib/errors.js';
import { actionSheet, confirmSheet, promptSheet } from './bottomSheet.js';
import { openEmojiSheet, QUICK_EMOJI } from './emojiSheet.js';
import { copyText } from '../views/serversTab.js';
import { PROTECT } from '../../js/protection.mjs';
import { channelFlags } from '../../js/protectionDom.js';
import { messageAsText, checklistLevel } from '../../js/checklistModel.mjs';
import { openChecklistSheet } from './checklistCard.js';
import { notesTargets, saveMessageToNotes } from '../../js/saveToNotes.js';

const REMINDERS = [['remind5m', 5], ['remind1h', 60], ['remind3h', 180], ['remind24h', 1440], ['remind3d', 4320]];

// The same link the desktop menu copies, so it opens on either.
function messageLink(msg, { kind, params }) {
  const ids = kind === 'dm' ? [params.dmId] : kind === 'thread' ? [params.serverId, params.channelId, params.threadId] : [params.serverId, params.channelId];
  return `${location.origin}/#msg=${kind}:${ids.join(':')}:${msg.id}`;
}

async function remind(msg) {
  const minutes = await actionSheet({ title: t('msgMenu.remindMe'), items: REMINDERS.map(([key, m]) => ({ id: String(m), label: t(`msgMenu.${key}`) })) });
  if (!minutes) return;
  await api.createReminder(msg.id, Number(minutes));
  toast(t('msgMenu.reminderSetToast'));
}

async function saveToNotes(msg, ctx) {
  const targets = notesTargets();
  const pick = targets.length === 1 ? '0' : await actionSheet({ title: t('msgMenu.saveToNotes'), items: targets.map((x, i) => ({ id: String(i), label: `${x.serverName} · ${x.channelName}` })) });
  if (pick) await saveMessageToNotes(msg, { kind: ctx.kind, ...ctx.params }, targets[Number(pick)]);
}

async function toggleReaction(msg, emoji) {
  const mine = msg.reactions.find((r) => r.emoji === emoji)?.userIds.includes(state.me.id);
  try { await (mine ? api.removeReaction(msg.id, emoji) : api.addReaction(msg.id, emoji)); } catch (err) { handleError(err); }
}

async function forwardTargets() {
  const targets = state.dms.map((d) => ({
    id: `dm:${d.id}`,
    label: d.isGroup ? (d.name || d.members.map((u) => nameFor(u)).join(', ')) : nameFor(d.members[0]),
  }));
  for (const [serverId, detail] of state.serverDetail) {
    for (const c of detail.channels) if (['public', 'private', 'announcement'].includes(c.type)) targets.push({ id: `channel:${c.id}`, label: `${detail.server.name} #${c.name}`, serverId });
  }
  return targets;
}

async function forward(msg) {
  const targets = await forwardTargets();
  const pick = await actionSheet({ title: t('m.forwardTo'), items: targets.map((x) => ({ id: x.id, label: x.label })) });
  if (!pick) return;
  const [scopeType, scopeId] = pick.split(':');
  try { await api.forwardMessage(msg.id, { scopeType, scopeId: Number(scopeId) }); toast(t('m.forwardSent')); } catch (err) { handleError(err); }
}

async function report(msg) {
  const reason = await actionSheet({ title: t('m.actReport'), items: [
    { id: 'spam', label: t('m.reportReasonSpam') }, { id: 'harassment', label: t('m.reportReasonHarassment') }, { id: 'other', label: t('m.reportReasonOther') },
  ] });
  if (!reason) return;
  const details = await promptSheet({ title: t('profile.detailsLabel'), placeholder: t('profile.detailsPlaceholder'), okLabel: t('profile.submitReportButton'), allowEmpty: true });
  if (details === null) return;
  try { await api.fileReport({ reportedUserId: msg.author.id, reason, details, messageId: msg.id, plaintextEvidence: msg.content }); toast(t('m.reportSent')); } catch (err) { handleError(err); }
}

async function createThread(msg, ctx) {
  const title = await promptSheet({ title: t('m.actThread'), placeholder: t('m.threadTitlePh'), value: (msg.content || '').slice(0, 60), okLabel: t('m.threadCreate') });
  if (!title) return;
  try {
    const res = await api.createThread(ctx.params.serverId, ctx.params.channelId, {
      title, content: t('chat.startedFromTemplate', { snippet: (msg.content || '').slice(0, 200) }), parentMessageId: msg.id,
    });
    nav.push('chat', { kind: 'thread', serverId: ctx.params.serverId, channelId: ctx.params.channelId, threadId: res.thread.id });
  } catch (err) { handleError(err); }
}

export async function openMessageSheet(msg, ctx) {
  const mine = msg.author.id === state.me.id;
  const marked = state.bookmarkIds.has(msg.id);
  const copyAllowed = ctx.kind === 'dm' || !(channelFlags(ctx.params.serverId, ctx.params.channelId) & PROTECT.copy);
  const items = [
    { id: 'react', icon: icons.smile(20), label: t('m.actReact') },
    ctx.canSend && { id: 'reply', icon: icons.reply(20), label: t('m.actReply') },
    copyAllowed && messageAsText(msg) && { id: 'copy', icon: icons.copy(20), label: t('m.actCopy') },
    (mine || ctx.canEditOthers) && ctx.canSend && { id: 'edit', icon: icons.edit(20), label: t('m.actEdit') },
    checklistLevel(msg.checklist, state.me.id) === 'edit' && { id: 'checklist', icon: icons.check(20), label: t('checklist.editTitle') },
    (ctx.kind === 'dm' || ctx.canManage) && { id: msg.pinnedAt ? 'unpin' : 'pin', icon: icons.pin(20), label: msg.pinnedAt ? t('m.actUnpin') : t('m.actPin') },
    ctx.kind === 'channel' && ctx.canSend && { id: 'thread', icon: icons.messageSquare(20), label: t('m.actThread') },
    copyAllowed && { id: 'forward', icon: icons.forward(20), label: t('m.actForward') },
    { id: marked ? 'unbookmark' : 'bookmark', icon: icons.bookmark(20), label: marked ? t('m.actUnbookmark') : t('m.actBookmark') },
    copyAllowed && notesTargets().length > 0 && { id: 'notes', icon: icons.book(20), label: t('msgMenu.saveToNotes') },
    { id: 'remind', icon: icons.clock(20), label: t('msgMenu.remindMe') },
    { id: 'link', icon: icons.link(20), label: t('msgMenu.copyLink') },
    // Android's WebView has no speech synthesis, so the app itself never offers this.
    typeof speechSynthesis !== 'undefined' && messageAsText(msg) && { id: 'speak', icon: icons.headphones(20), label: t('msgMenu.readAloud') },
    ctx.seen?.eligible(msg) && { id: 'seen', icon: icons.eye(20), label: t('msgMenu.seenBy') },
    !mine && { id: 'report', icon: icons.flag(20), label: t('m.actReport') },
    (mine || ctx.canManage) && { id: 'delete', icon: icons.trash(20), label: t('m.actDelete'), danger: true },
  ].filter(Boolean);
  const header = `<div class="m-quick">${QUICK_EMOJI.map((e) => `<button class="m-quick-btn" data-id="emoji:${escapeHtml(e)}">${e}</button>`).join('')}</div>`;
  const id = await actionSheet({ items, header });
  if (!id) return;
  if (id.startsWith('emoji:')) return toggleReaction(msg, id.slice(6));
  try {
    switch (id) {
      case 'react': { const e = await openEmojiSheet(ctx.customEmoji || [], null, ctx.kind === 'dm' ? t('emojiPicker.serverEmoji') : undefined); if (e) await toggleReaction(msg, e); break; }
      case 'reply': ctx.composer.setReply(msg); break;
      case 'copy': await copyText(messageAsText(msg)); toast(t('m.copied')); break;
      case 'edit': ctx.composer.setEdit(msg); break;
      case 'checklist': openChecklistSheet(ctx, msg); break;
      case 'pin': await api.pinMessage(msg.id); break;
      case 'unpin': await api.unpinMessage(msg.id); break;
      case 'thread': await createThread(msg, ctx); break;
      case 'forward': await forward(msg); break;
      case 'bookmark': await api.addBookmark(msg.id); state.bookmarkIds.add(msg.id); break;
      case 'unbookmark': await api.removeBookmark(msg.id); state.bookmarkIds.delete(msg.id); break;
      case 'notes': await saveToNotes(msg, ctx); break;
      case 'remind': await remind(msg); break;
      case 'link': await copyText(messageLink(msg, ctx)); toast(t('msgMenu.linkCopiedToast')); break;
      case 'speak': speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(messageAsText(msg))); break;
      case 'seen': ctx.seen.open(msg); break;
      case 'report': await report(msg); break;
      case 'delete': if (await confirmSheet(t('m.deleteConfirm'))) await api.deleteMessage(msg.id); break;
      default: break;
    }
  } catch (err) { handleError(err); }
}
