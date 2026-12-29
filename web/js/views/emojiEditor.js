import { icons } from '../icons.js';
import { escapeHtml, toast, apiErrorMessage } from '../utils.js';
import { t } from '../i18n.js';
import { bulkUploadHtml, wireBulkUpload, wireInlineRename } from '../assetBulk.js';

export function renderEmojiEditor(container, { emoji, upload, remove, rename, onChange }) {
  container.innerHTML = `
    <p class="hint" style="margin:0 0 16px">${t('serverSettings.emojiHint')}</p>
    <div class="field">
      <label>${t('serverSettings.uploadNewLabel')}</label>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input class="input" id="em-name" placeholder="${t('serverSettings.emojiNamePlaceholder')}" maxlength="32" style="width:200px">
        <button type="button" class="btn btn-secondary" id="em-file-btn">${t('serverSettings.chooseImageButton')}</button>
        <input type="file" id="em-file-input" class="hidden" accept="image/png,image/jpeg,image/gif,image/webp">
        <span id="em-file-name" class="hint"></span>
      </div>
      <div class="error-text" id="em-err"></div>
      <button class="btn btn-primary" id="em-upload-btn" style="margin-top:10px">${t('admin.uploadButton')}</button>
      ${bulkUploadHtml('image/png,image/jpeg,image/gif,image/webp', 'em-bulk')}
    </div>
    <div class="divider"></div>
    <div class="field">
      <label>${t('serverSettings.emojiCountLabel', { count: emoji.length })}</label>
      <div id="em-grid" style="display:flex;flex-wrap:wrap;gap:10px"></div>
    </div>`;

  const gridEl = container.querySelector('#em-grid');
  gridEl.innerHTML = emoji.length
    ? emoji.map((e) => `
        <div style="width:88px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px;text-align:center;border-radius:var(--radius-sm)" class="list-row">
          <img loading="lazy" decoding="async" src="${escapeHtml(e.image_path)}" alt=":${escapeHtml(e.name)}:" style="width:40px;height:40px;object-fit:contain">
          <div style="font-size:12px;color:var(--text-muted);word-break:break-all" ${rename ? `data-rename-id="${e.id}" data-rename-name="${escapeHtml(e.name)}"` : ''}>:${escapeHtml(e.name)}:</div>
          <button class="btn-icon" data-emoji-delete="${e.id}" title="${t('stickerEditor.removeTitle')}">${icons.trash(14)}</button>
        </div>`).join('')
    : `<div class="empty-state" style="height:auto;padding:16px 0"><p>${t('serverSettings.noCustomEmojiYet')}</p></div>`;

  gridEl.querySelectorAll('[data-emoji-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try { await remove(Number(btn.dataset.emojiDelete)); await onChange(); }
      catch (err) { toast(apiErrorMessage(err, t('stickerEditor.removeError')), { type: 'error' }); }
    });
  });

  wireBulkUpload(container, { existingNames: emoji.map((e) => e.name), upload, onDone: async () => onChange() });
  if (rename) wireInlineRename(gridEl, { rename, onDone: async () => onChange(), prefix: ':', suffix: ':' });

  let chosenFile = null;
  const fileInput = container.querySelector('#em-file-input');
  container.querySelector('#em-file-btn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    chosenFile = fileInput.files[0] || null;
    container.querySelector('#em-file-name').textContent = chosenFile ? chosenFile.name : '';
  });

  container.querySelector('#em-upload-btn').addEventListener('click', async () => {
    const name = container.querySelector('#em-name').value.trim();
    const errEl = container.querySelector('#em-err');
    if (!/^[a-zA-Z0-9_]{2,32}$/.test(name)) { errEl.textContent = t('serverSettings.emojiNameValidationError'); return; }
    if (!chosenFile) { errEl.textContent = t('serverSettings.chooseImageFirstError'); return; }
    try {
      await upload(name, chosenFile);
      await onChange();
      toast(t('serverSettings.emojiUploadedToast'));
    } catch (err) { errEl.textContent = apiErrorMessage(err, t('serverSettings.couldNotUploadEmojiError')); }
  });
}
