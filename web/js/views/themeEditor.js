import { openModal } from './modal.js';
import { t } from '../i18n.js';
import { escapeHtml } from '../utils.js';
import { icons } from '../icons.js';
import { COLOR_FIELDS, GRADIENT_FIELDS, SIDEBAR_GRADIENT_FIELDS, FONT_LABELS, PRESETS, DEFAULT_THEME, generateCss } from '../theme.js';

// The app's built-in values (web/css/base.css :root) for everything the preview uses, so the dummy GUI
// shows exactly what an empty theme field would give — never leaking the user's currently applied theme.
const MOCK_DEFAULTS = `--bg-rail:#1e1f22;--bg-sidebar:#2b2d31;--bg-primary:#313338;--bg-floating:#111214;--bg-modal:#313338;--bg-input:#383a40;--bg-hover:#35373c;--bg-active:#404249;--bg-message-hover:#2e3035;--brand:#0d9488;--brand-hover:#0b7a70;--brand-light:#2db5a6;--text-primary:#f2f3f5;--text-secondary:#b5bac1;--text-muted:#949ba4;--green:#23a55a;--red:#f23f43;--border-subtle:rgba(255,255,255,0.06);--font-stack:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;`;

export function mockStyle(theme) {
  const css = generateCss(theme).replace(/^:root\s*\{/, '').replace(/\}\s*$/, '').replace(/\s*\n\s*/g, '');
  return MOCK_DEFAULTS + css;
}

const colorLabel = (key) => t('userSettings.color' + key[0].toUpperCase() + key.slice(1));

function mockHtml() {
  const msg = (name, color, text, own) => `
    <div class="te-msg"><div class="te-av" style="background:${color}"></div><div><div class="te-name" data-field="textPrimary">${name}</div><div class="te-text" data-field="${own ? 'brand' : 'textSecondary'}">${text}</div></div></div>`;
  return `
    <div class="te-rail" data-field="bgRail">
      <div class="te-srv te-srv-active" data-field="brand"></div><div class="te-srv"></div><div class="te-srv"></div>
    </div>
    <div class="te-side" data-field="bgSidebar">
      <div class="te-side-title">MeshCrowd</div>
      <div class="te-ch te-ch-active"># general</div><div class="te-ch"># random</div><div class="te-ch te-ch-unread"># announcements</div>
      <div class="te-ch-label" data-field="textSecondary">${escapeHtml(t('userSettings.themeEditorPreviewVoice'))}</div>
      <div class="te-ch">&#128266; lounge</div>
    </div>
    <div class="te-main" data-field="bgPrimary">
      <div class="te-top"># general</div>
      <div class="te-msgs">
        ${msg('Alex', '#9b59f6', escapeHtml(t('userSettings.themeEditorPreviewMsg1')), false)}
        ${msg('Sam', '#f2683f', escapeHtml(t('userSettings.themeEditorPreviewMsg2')), false)}
        ${msg('You', '#2f9e5c', '@Alex ' + escapeHtml(t('userSettings.themeEditorPreviewMsg3')), true)}
      </div>
      <div class="te-pop" data-field="bgFloating">
        <div class="te-pop-title" data-field="textPrimary">${escapeHtml(t('userSettings.themeEditorPreviewPopover'))}</div>
        <div class="te-pop-row">${escapeHtml(t('userSettings.themeEditorPreviewOption'))}</div>
        <div class="te-pop-row te-pop-sel">${escapeHtml(t('userSettings.themeEditorPreviewSelected'))}</div>
        <div class="te-pop-btns"><span class="te-btn te-btn-primary" data-field="brand">${escapeHtml(t('userSettings.themeEditorPreviewButton'))}</span><span class="te-btn">${escapeHtml(t('common.cancel'))}</span></div>
      </div>
      <div class="te-input">${escapeHtml(t('userSettings.themeEditorPreviewComposer'))}</div>
    </div>`;
}

export function openThemeEditor({ theme, onSave }) {
  let pending = { ...DEFAULT_THEME, ...theme };
  let selected = null;

  openModal({
    title: t('userSettings.themeEditorTitle'),
    wide: true,
    render(body, close) {
      body.innerHTML = `
        <div class="te-layout">
          <div class="te-controls">
            <div class="field"><label>${t('userSettings.presetsLabel')}</label>
              <select class="select" id="te-preset"><option value="">—</option>${PRESETS.map((p) => `<option>${escapeHtml(p.name)}</option>`).join('')}</select></div>
            <div class="hint">${t('userSettings.themeEditorHint')}</div>
            ${COLOR_FIELDS.map((f) => `
              <div class="field theme-color-row" data-row="${f.key}">
                <label>${escapeHtml(colorLabel(f.key))}</label>
                <div style="display:flex;align-items:center;gap:8px">
                  <input type="color" class="theme-color-input" data-key="${f.key}" value="${pending[f.key] || f.default}">
                  <button type="button" class="btn-icon" data-clear="${f.key}" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
                </div>
              </div>`).join('')}
            <div class="divider"></div>
            ${[...GRADIENT_FIELDS, ...SIDEBAR_GRADIENT_FIELDS].map((f) => `
              <div class="field theme-color-row">
                <label>${t({ gradFrom: 'userSettings.gradientStartLabel', gradTo: 'userSettings.gradientEndLabel', sbFrom: 'userSettings.sidebarGradientStartLabel', sbTo: 'userSettings.sidebarGradientEndLabel' }[f.key])}</label>
                <div style="display:flex;align-items:center;gap:8px">
                  <input type="color" class="theme-color-input" data-key="${f.key}" value="${pending[f.key] || f.default}">
                  <button type="button" class="btn-icon" data-clear="${f.key}" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
                </div>
              </div>`).join('')}
            <div class="field theme-color-row"><label>${t('userSettings.gradientAngleLabel')}</label><input type="range" min="0" max="360" step="5" data-angle="gradAngle" value="${Number.isInteger(pending.gradAngle) ? pending.gradAngle : 135}"></div>
            <div class="field theme-color-row"><label>${t('userSettings.sidebarGradientAngleLabel')}</label><input type="range" min="0" max="360" step="5" data-angle="sbAngle" value="${Number.isInteger(pending.sbAngle) ? pending.sbAngle : 180}"></div>
            <div class="divider"></div>
            <div class="field"><label>${t('userSettings.fontLabel')}</label>
              <select class="select" id="te-font">${Object.entries(FONT_LABELS).map(([k, label]) => `<option value="${k}" ${pending.font === k ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select></div>
          </div>
          <div class="te-preview"><div class="te-mock" id="te-mock">${mockHtml()}</div></div>
        </div>`;

      const mock = body.querySelector('#te-mock');
      const paintMock = () => { mock.setAttribute('style', mockStyle(pending)); };
      const select = (field) => {
        selected = field;
        mock.querySelectorAll('.te-sel').forEach((n) => n.classList.remove('te-sel'));
        body.querySelectorAll('.te-row-sel').forEach((n) => n.classList.remove('te-row-sel'));
        if (!field) return;
        mock.querySelectorAll(`[data-field="${field}"]`).forEach((n) => n.classList.add('te-sel'));
        const row = body.querySelector(`[data-row="${field}"]`);
        if (row) { row.classList.add('te-row-sel'); row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      };
      paintMock();

      mock.addEventListener('click', (e) => {
        const el = e.target.closest('[data-field]');
        if (el) select(el.dataset.field === selected ? null : el.dataset.field);
      });
      body.querySelectorAll('input[data-key]').forEach((input) => {
        input.addEventListener('input', () => { pending[input.dataset.key] = input.value; paintMock(); });
        input.addEventListener('focus', () => { if (COLOR_FIELDS.some((f) => f.key === input.dataset.key)) select(input.dataset.key); });
      });
      body.querySelectorAll('[data-clear]').forEach((btn) => btn.addEventListener('click', () => {
        const key = btn.dataset.clear;
        pending[key] = '';
        const field = [...COLOR_FIELDS, ...GRADIENT_FIELDS, ...SIDEBAR_GRADIENT_FIELDS].find((f) => f.key === key);
        body.querySelector(`input[data-key="${key}"]`).value = field.default;
        paintMock();
      }));
      body.querySelectorAll('input[data-angle]').forEach((input) => input.addEventListener('input', () => { pending[input.dataset.angle] = Number(input.value); paintMock(); }));
      body.querySelector('#te-font').addEventListener('change', (e) => { pending.font = e.target.value; paintMock(); });
      body.querySelector('#te-preset').addEventListener('change', (e) => {
        const preset = PRESETS.find((p) => p.name === e.target.value);
        if (!preset) return;
        pending = { ...DEFAULT_THEME, ...preset.theme, chatFont: pending.chatFont, chatSize: pending.chatSize };
        body.querySelectorAll('input[data-key]').forEach((input) => {
          const f = [...COLOR_FIELDS, ...GRADIENT_FIELDS, ...SIDEBAR_GRADIENT_FIELDS].find((x) => x.key === input.dataset.key);
          input.value = pending[input.dataset.key] || f.default;
        });
        body.querySelectorAll('input[data-angle]').forEach((input) => { input.value = Number.isInteger(pending[input.dataset.angle]) ? pending[input.dataset.angle] : (input.dataset.angle === 'gradAngle' ? 135 : 180); });
        body.querySelector('#te-font').value = pending.font || 'default';
        paintMock();
      });

      const footer = document.createElement('div');
      footer.className = 'te-footer';
      footer.innerHTML = `<button type="button" class="btn btn-secondary" id="te-cancel">${t('common.cancel')}</button><button type="button" class="btn" id="te-save">${t('userSettings.themeEditorApply')}</button>`;
      body.appendChild(footer);
      footer.querySelector('#te-cancel').addEventListener('click', close);
      footer.querySelector('#te-save').addEventListener('click', async () => { await onSave({ ...pending }); close(); });
    },
  });
}
