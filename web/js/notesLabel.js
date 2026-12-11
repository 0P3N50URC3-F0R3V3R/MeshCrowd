import { api } from './api.js';
import { icons } from './icons.js';
import { state } from './state.js';
import { t } from './i18n.js';
import { escapeHtml, apiErrorMessage } from './utils.js';
import { openModal } from './views/modal.js';
import { openEmojiPicker } from './views/emojiPicker.js';

export const NOTES_NAME_MAX = 40;

export const notesName = () => state.uiPrefs?.notesName || t('notes.defaultName');

// The user's own emoji when set, otherwise the book icon.
export function notesIconHtml(size) {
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
          <div style="display:flex;gap:8px;align-items:center">
            <input class="input" id="nc-icon" maxlength="16" style="max-width:90px;text-align:center;font-size:18px" placeholder="${escapeHtml(t('notes.customIconPh'))}" value="${escapeHtml(state.uiPrefs?.notesIcon || '')}">
            <button type="button" class="btn btn-secondary" id="nc-pick">${icons.smile(16)}</button>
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
      body.querySelector('#nc-pick').addEventListener('click', (e) => openEmojiPicker(e.currentTarget, (emoji) => { iconEl.value = emoji; }));
      async function save(name, icon) {
        try {
          const res = await api.setUiPrefs({ notesName: name, notesIcon: icon });
          delete state.uiPrefs.notesName; delete state.uiPrefs.notesIcon;
          Object.assign(state.uiPrefs, res.uiPrefs);
          applyNotesLabel();
          close();
        } catch (err) { errEl.textContent = apiErrorMessage(err); }
      }
      body.querySelector('#nc-save').addEventListener('click', () => save(nameEl.value.trim(), iconEl.value.trim()));
      body.querySelector('#nc-reset').addEventListener('click', () => save('', ''));
    },
  });
}
