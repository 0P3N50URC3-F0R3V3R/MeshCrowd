import { api } from '../api.js';
import { state } from '../state.js';
import { icons } from '../icons.js';
import { t } from '../i18n.js';
import { escapeHtml, toast, avatarHtml, apiErrorMessage, debounce, formatBytes } from '../utils.js';
import { openModal, confirmTypedModal } from './modal.js';

// Group creator only (enforced server-side too) — always immediate, no grace-period option,
// this is a small self-service cleanup action, not the heavier instance-wide admin tooling.
export function openDmPruneModal(dm) {
  let cutoff = '';
  let purgeAttachments = false;
  let preview = null;
  openModal({
    title: t('shell.pruneGroupHistoryTitle'),
    render(body, close) { draw(body, close); },
  });
  function draw(body, close) {
    body.innerHTML = `
      <p class="hint" style="margin-top:0">${t('shell.pruneGroupHint')}</p>
      <div class="field">
        <label>${t('shell.deleteMessagesBeforeLabel')}</label>
        <input class="input" type="date" id="dp-cutoff" value="${escapeHtml(cutoff)}" style="max-width:200px">
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="dp-attachments" ${purgeAttachments ? 'checked' : ''}>
        ${t('shell.alsoDeleteAttachmentsCheckbox')}
      </label>
      ${preview ? `
        <div class="empty-state" style="height:auto;padding:12px;border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:12px;text-align:left">
          <p>${t('shell.pruneSummary', { count: preview.messageCount, attachmentClause: purgeAttachments ? t('shell.pruneAttachmentClause', { count: preview.attachmentCount, size: formatBytes(preview.attachmentBytes) }) : '' })}</p>
        </div>` : ''}
      <div class="error-text" id="dp-err"></div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-secondary" id="dp-preview">${t('shell.previewButton')}</button>
        <button class="btn btn-danger" id="dp-execute" ${preview ? '' : 'disabled'}>${t('shell.pruneNowButton')}</button>
      </div>`;
    body.querySelector('#dp-cutoff').addEventListener('change', (e) => { cutoff = e.target.value; preview = null; });
    body.querySelector('#dp-attachments').addEventListener('change', (e) => { purgeAttachments = e.target.checked; preview = null; draw(body, close); });
    body.querySelector('#dp-preview').addEventListener('click', async () => {
      const errEl = body.querySelector('#dp-err');
      errEl.textContent = '';
      if (!cutoff) { errEl.textContent = t('shell.pickCutoffDateError'); return; }
      try { preview = await api.dmPrunePreview(dm.id, { cutoff, purgeAttachments }); draw(body, close); }
      catch (err) { errEl.textContent = apiErrorMessage(err, t('shell.couldNotPreview')); }
    });
    body.querySelector('#dp-execute').addEventListener('click', () => {
      const label = dm.name || dm.members.map((u) => u.displayName).join(', ');
      confirmTypedModal({
        title: t('shell.pruneGroupHistoryTitle'),
        message: t('shell.pruneConfirmMessage', { count: preview.messageCount, attachmentClause: purgeAttachments ? t('shell.pruneConfirmAttachmentClause', { count: preview.attachmentCount }) : '' }),
        expectedText: label,
        confirmLabel: t('shell.pruneForeverButton'),
        onConfirm: async () => {
          try {
            const res = await api.dmPruneExecute(dm.id, { cutoff, purgeAttachments });
            toast(t('shell.prunedMessagesToast', { count: res.messageCount }));
            close();
          } catch (err) { toast(apiErrorMessage(err, t('shell.couldNotPrune')), { type: 'error' }); }
        },
      });
    });
  }
}

// Friends are always listed (regardless of their own discoverable setting — you already know
// each other); anyone else only turns up via search, and only if they haven't hidden
// themselves from search (users.discoverable), same rule the friend-request finder already
// uses. Picking someone grants immediate access — no invite code to copy/paste.
export function openInviteMemberModal(serverId, channel) {
  let results = null;
  let inviting = new Set();

  openModal({
    title: t('shell.inviteToChannel', { channel: channel.name }),
    render(body) {
      draw();
      function draw() {
        const friends = state.friends.friends.map((f) => f.user);
        body.innerHTML = `
          <div class="field">
            <input class="input" id="im-search" placeholder="${t('shell.searchByUsernamePlaceholder')}">
          </div>
          <div id="im-list"></div>`;
        renderList(friends);

        const searchInput = body.querySelector('#im-search');
        const doSearch = debounce(async () => {
          const q = searchInput.value.trim();
          if (!q) { renderList(friends); return; }
          try { results = (await api.searchUsers(q)).users; } catch { results = []; }
          renderList(results);
        }, 250);
        searchInput.addEventListener('input', doSearch);
      }

      function renderList(users) {
        const listEl = body.querySelector('#im-list');
        if (!listEl) return;
        if (users.length === 0) {
          listEl.innerHTML = `<div class="empty-state" style="padding:20px 0"><p>${t('shell.noOneFound')}</p></div>`;
          return;
        }
        listEl.innerHTML = users.map((u) => `
          <div class="list-row">
            ${avatarHtml(u, 36)}
            <div class="lr-main"><div class="lr-title">${escapeHtml(u.displayName)}</div><div class="lr-sub">@${escapeHtml(u.username)}</div></div>
            <button class="btn btn-secondary" data-invite-user="${u.id}" ${inviting.has(u.id) ? 'disabled' : ''}>${inviting.has(u.id) ? t('shell.invitedButton') : t('shell.inviteButton')}</button>
          </div>`).join('');
        listEl.querySelectorAll('[data-invite-user]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const userId = Number(btn.dataset.inviteUser);
            btn.disabled = true;
            btn.textContent = t('shell.invitingButton');
            try {
              await api.directInviteToChannel(serverId, channel.id, userId);
              inviting.add(userId);
              btn.textContent = t('shell.invitedButton');
              toast(t('shell.inviteSentToast'));
            } catch (err) {
              btn.disabled = false;
              btn.textContent = t('shell.inviteButton');
              toast(apiErrorMessage(err, t('shell.couldNotInviteUser')), { type: 'error' });
            }
          });
        });
      }
    },
  });
}

export function openAboutModal() {
  openModal({
    title: t('shell.aboutMeshcordTitle'),
    render(body) {
      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
          <div style="width:48px;height:48px;color:var(--brand)">${icons.dismesh(48)}</div>
          <div><div style="font-weight:700;font-size:18px">MeshCrowd <span style="font-weight:400;font-size:13px;color:var(--text-muted)">v${escapeHtml(state.config.version || '0.0.0')}</span></div><div style="color:var(--text-muted);font-size:13px">${t('shell.aboutTagline')}</div></div>
        </div>
        <p style="color:var(--text-secondary);font-size:14px;line-height:1.6">
          ${t('shell.aboutDescription')}
        </p>
        <div class="activity-section-label" style="margin-top:16px">${t('shell.keyboardShortcutsLabel')}</div>
        <p style="color:var(--text-secondary);font-size:13px;line-height:1.8">
          <strong>Enter</strong> ${t('shell.shortcutSend')} &nbsp;·&nbsp; <strong>Shift+Enter</strong> ${t('shell.shortcutNewLine')}<br>
          <strong>↑</strong> ${t('shell.shortcutEditLast')}<br>
          <strong>Esc</strong> ${t('shell.shortcutCloseModal')}
        </p>`;
    },
  });
}
