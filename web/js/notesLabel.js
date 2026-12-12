import { api } from './api.js';
import { icons } from './icons.js';
import { state } from './state.js';
import { t } from './i18n.js';
import { escapeHtml, apiErrorMessage } from './utils.js';
import { openModal } from './views/modal.js';
import { openEmojiPicker } from './views/emojiPicker.js';

export const NOTES_NAME_MAX = 40;

export const notesName = () => state.uiPrefs?.notesName || t('notes.defaultName');

// The user's own picture or emoji when set, otherwise the book icon.
export function notesIconHtml(size) {
  const image = state.uiPrefs?.notesIconImage;
  if (image) return `<img src="${escapeHtml(image)}" alt="" style="width:${size}px;height:${size}px;border-radius:4px;object-fit:cover">`;
  const emoji = state.uiPrefs?.notesIcon;
  return emoji ? `<span class="notes-emoji" style="font-size:${Math.round(size * 0.95)}px;line-height:1">${escapeHtml(emoji)}</span>` : icons.book(size);
}

// Repaints every Notes label and icon already on screen (sidebars, headers, phone rows).
export function applyNotesLabel() {
  document.querySelectorAll('[data-notes-label]').forEach((el) => { el.textContent = notesName(); });
  document.querySelectorAll('[data-notes-icon]').forEach((el) => { el.innerHTML = notesIconHtml(Number(el.dataset.notesIcon) || 16); });
}

export function openNotesCustomize() {
  openModal({
    title: t('notes.customizeTitle'),
    render(body, close) {
      body.innerHTML = `
        <div class="field"><label>${t('notes.customName')}</label>
          <input class="input" id="nc-name" maxlength="${NOTES_NAME_MAX}" placeholder="${escapeHtml(t('notes.defaultName'))}" value="${escapeHtml(state.uiPrefs?.notesName || '')}"></div>
        <div class="field"><label>${t('notes.customIcon')}</label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input class="input" id="nc-icon" maxlength="16" style="max-width:90px;text-align:center;font-size:18px" placeholder="${escapeHtml(t('notes.customIconPh'))}" value="${escapeHtml(state.uiPrefs?.notesIcon || '')}">
            <button type="button" class="btn btn-secondary" id="nc-pick">${icons.smile(16)}</button>
            <span id="nc-preview" style="display:flex"></span>
            <button type="button" class="btn btn-secondary" id="nc-upload">${t('userSettings.uploadImageButton')}</button>
            <button type="button" class="btn btn-ghost" id="nc-unimage">${t('notes.customImageRemove')}</button>
            <input type="file" id="nc-file" accept="image/png,image/jpeg,image/gif,image/webp" style="display:none">
          </div>
          <div class="hint">${t('notes.customHint')}</div></div>
        <div class="error-text" id="nc-err"></div>
        <div style="display:flex;gap:8px;justify-content:space-between">
          <button type="button" class="btn btn-secondary" id="nc-reset">${t('notes.customReset')}</button>
          <button type="button" class="btn btn-primary" id="nc-save">${t('common.save')}</button>
        </div>`;
      const nameEl = body.querySelector('#nc-name');
      const iconEl = body.querySelector('#nc-icon');
      const errEl = body.querySelector('#nc-err');
      const fileEl = body.querySelector('#nc-file');
      const saveEl = body.querySelector('#nc-save');
      let image = state.uiPrefs?.notesIconImage || '';
      function setImage(path) {
        image = path;
        body.querySelector('#nc-preview').innerHTML = path ? `<img src="${escapeHtml(path)}" alt="" style="width:32px;height:32px;border-radius:6px;object-fit:cover">` : '';
        body.querySelector('#nc-unimage').style.display = path ? '' : 'none';
      }
      setImage(image);
      body.querySelector('#nc-pick').addEventListener('click', (e) => openEmojiPicker(e.currentTarget, (emoji) => { iconEl.value = emoji; setImage(''); }));
      iconEl.addEventListener('input', () => { if (iconEl.value.trim()) setImage(''); });
      body.querySelector('#nc-unimage').addEventListener('click', () => setImage(''));
      body.querySelector('#nc-upload').addEventListener('click', () => fileEl.click());
      fileEl.addEventListener('change', async () => {
        const file = fileEl.files[0];
        fileEl.value = '';
        if (!file) return;
        errEl.textContent = '';
        saveEl.disabled = true;
        try {
          setImage((await api.uploadFolderIcon(file)).iconPath);
          iconEl.value = '';
        } catch (err) { errEl.textContent = apiErrorMessage(err, t('serverRail.couldNotUploadImage')); }
        saveEl.disabled = false;
      });
      async function save(name, icon, picture) {
        try {
          const res = await api.setUiPrefs({ notesName: name, notesIcon: icon, notesIconImage: picture });
          delete state.uiPrefs.notesName; delete state.uiPrefs.notesIcon; delete state.uiPrefs.notesIconImage;
          Object.assign(state.uiPrefs, res.uiPrefs);
          applyNotesLabel();
          close();
        } catch (err) { errEl.textContent = apiErrorMessage(err); }
      }
      body.querySelector('#nc-save').addEventListener('click', () => save(nameEl.value.trim(), iconEl.value.trim(), image));
      body.querySelector('#nc-reset').addEventListener('click', () => save('', '', ''));
    },
  });
}
