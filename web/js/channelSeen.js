// "Seen by" for one channel, shared by the desktop and phone chat views.
import { api } from './api.js';
import { bus } from './bus.js';
import { t } from './i18n.js';
import { isSelf, nameFor } from './state.js';
import { escapeHtml, avatarHtml } from './utils.js';
import { openModal } from './views/modal.js';

export function channelSeen(channelId, repaint) {
  let since = null;
  const readers = new Map(); // userId -> { user, lastReadMessageId }
  let alive = true;

  async function load() {
    let res;
    try { res = await api.getChannelSeen(channelId); } catch { return; }
    if (!alive) return;
    const was = since !== null;
    since = res.since;
    readers.clear();
    for (const r of res.readers) readers.set(r.userId, r);
    if (was || since !== null) repaint();
  }

  const offs = [
    bus.on('ws:channel_seen', (e) => { if (e.channelId === channelId) load(); }),
    bus.on('ws:channel_read', (e) => {
      if (e.channelId !== channelId) return;
      const r = readers.get(e.userId);
      if (!r) { load(); return; }
      if (e.messageId <= r.lastReadMessageId) return;
      r.lastReadMessageId = e.messageId;
      repaint();
    }),
    bus.on('ws:open', load),
  ];
  load();

  const eligible = (msg) => since !== null && !!msg && !msg.eventType && !msg.pending && msg.id > since;
  const readersOf = (msg) => [...readers.values()]
    .filter((r) => r.lastReadMessageId >= msg.id && r.userId !== msg.author.id && !isSelf(r.userId))
    .map((r) => r.user);

  function open(msg) {
    const list = readersOf(msg);
    openModal({
      title: t('chat.seenListTitle'),
      render(body) {
        body.innerHTML = list.length
          ? list.map((u) => `<div class="list-row">${avatarHtml(u, 32)}<div class="lr-main"><div class="lr-title">${escapeHtml(nameFor(u))}</div><div class="lr-sub">@${escapeHtml(u.username)}</div></div></div>`).join('')
          : `<div class="empty-state" style="padding:20px 0"><p>${t('chat.seenNobody')}</p></div>`;
      },
    });
  }

  // The marker under the newest message; `data-seen` carries its id for the click that opens the list.
  function tagHtml(messages, className) {
    const last = [...messages].reverse().find((m) => !m.eventType && !m.pending);
    if (!eligible(last)) return '';
    const list = readersOf(last);
    if (!list.length) return '';
    const label = list.length === 1 ? t('chat.seenBySingle', { name: escapeHtml(nameFor(list[0])) }) : t('chat.seenByMultiple', { count: list.length });
    return `<div class="${className}" data-seen="${last.id}" role="button" tabindex="0">${list.map((u) => avatarHtml(u, 16)).join('')}<span>${label}</span></div>`;
  }

  return {
    eligible,
    open,
    tagHtml,
    destroy() { alive = false; offs.forEach((off) => off()); },
  };
}
