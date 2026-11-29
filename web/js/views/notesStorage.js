import { api } from '../api.js';
import { t } from '../i18n.js';
import { escapeHtml, formatBytes, toast, apiErrorMessage } from '../utils.js';
import { openModal, confirmModal } from './modal.js';

const percent = ({ used, limit }) => (limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100);

function meterHtml(usage) {
  const pct = percent(usage);
  const level = usage.used >= usage.limit ? 'full' : pct >= 90 ? 'warn' : '';
  const label = t(level === 'full' ? 'notes.storageFull' : 'notes.storageUsed', { used: formatBytes(usage.used), limit: formatBytes(usage.limit) });
  return `<span class="up-bar"><i style="width:${pct}%"></i></span><span class="notes-quota-label ${level}">${escapeHtml(label)}</span>`;
}

export function paintMeter(el, usage) {
  el.hidden = !usage;
  if (!usage) return;
  el.innerHTML = meterHtml(usage);
  el.classList.toggle('warn', usage.used < usage.limit && percent(usage) >= 90);
  el.classList.toggle('full', usage.used >= usage.limit);
}

// Lists what the user's quota is spent on, per Notes channel. Contents are never shown: entries on
// servers the user has left cannot be opened, only deleted.
export function openNotesStorage({ onPurged }) {
  openModal({
    title: t('notes.storageTitle'),
    render(body) {
      const paint = (usage) => {
        body.innerHTML = `
          <div class="notes-quota notes-quota-static"></div>
          <p class="hint">${escapeHtml(t('notes.storageHint'))}</p>
          <div class="notes-storage-list"></div>`;
        paintMeter(body.querySelector('.notes-quota'), usage);
        const list = body.querySelector('.notes-storage-list');
        if (!usage.channels.length) list.innerHTML = `<p class="hint">${escapeHtml(t('notes.storageEmpty'))}</p>`;
        for (const c of usage.channels) {
          const row = document.createElement('div');
          row.className = 'notes-storage-row';
          row.innerHTML = `
            <div class="notes-storage-info">
              <div>${escapeHtml(`${c.serverName} › ${c.channelName}`)}${c.member ? '' : ` <span class="pill-static">${escapeHtml(t('notes.storageLeft'))}</span>`}</div>
              <div class="hint">${escapeHtml(t('notes.storageRow', { size: formatBytes(c.bytes), count: c.notes }))}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm">${escapeHtml(t('notes.storageDeleteAll'))}</button>`;
          row.querySelector('button').addEventListener('click', () => confirmModal({
            title: t('notes.storageDeleteAll'),
            message: escapeHtml(t('notes.storageDeleteConfirm', { server: c.serverName, channel: c.channelName })),
            confirmLabel: t('notes.storageDeleteAll'),
            onConfirm: async () => {
              try {
                const next = await api.purgeNotesStorage(c.channelId);
                paint(next);
                onPurged(c.channelId, next);
              } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
            },
          }));
          list.appendChild(row);
        }
      };
      body.innerHTML = `<p class="hint">…</p>`;
      api.notesStorage().then(paint).catch((err) => { body.innerHTML = `<p style="color:var(--danger)">${escapeHtml(apiErrorMessage(err))}</p>`; });
    },
  });
}
