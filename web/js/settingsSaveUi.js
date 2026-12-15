import { createAutosave, createDirtyForm, defaultEvent } from './settingsSave.mjs';
import { t } from './i18n.js';
import { apiErrorMessage } from './utils.js';

const kind = (el) => (el.tagName === 'INPUT' ? el.type : el.tagName);

function readOf(els) {
  const first = els[0];
  if (first.type === 'radio') return (els.find((e) => e.checked) || first).value;
  if (first.type === 'checkbox') return first.checked;
  if (first.type === 'number' || first.type === 'text' || first.tagName === 'TEXTAREA') return first.value.trim();
  return first.value;
}

function writeOf(els, v) {
  const first = els[0];
  if (first.type === 'radio') els.forEach((e) => { e.checked = e.value === v; });
  else if (first.type === 'checkbox') first.checked = !!v;
  else first.value = v;
}

// Applies a setting the moment it is changed: choices on change, text and numbers on blur or Enter.
// `target` is one element, or an array for a radio group. A rejected save puts the old value back and
// shows the error under the field. Returns { flush, destroy }.
export function autosave(target, save, { read = readOf, write = writeOf, onError } = {}) {
  const els = Array.isArray(target) ? target : [target];
  const first = els[0];
  const host = first.closest('.field, .checkbox-row') || first.parentElement;
  const tick = document.createElement('span');
  tick.className = 'saved-tick';
  tick.setAttribute('aria-live', 'polite');
  const err = document.createElement('div');
  err.className = 'error-text autosave-error';
  host.append(tick, err);
  let timer = null;
  const auto = createAutosave({ initial: read(els), save });

  async function commit() {
    const r = await auto.commit(read(els));
    clearTimeout(timer);
    if (r.ok) {
      err.textContent = '';
      if (auto.state() === 'saved') {
        tick.textContent = '✓ ' + t('common.saved');
        tick.classList.add('show');
        timer = setTimeout(() => tick.classList.remove('show'), 1500);
      }
    } else {
      write(els, r.revertTo);
      tick.classList.remove('show');
      err.textContent = apiErrorMessage(r.error);
      onError?.(r.error);
    }
  }

  const ev = defaultEvent(first.tagName, first.type);
  const onKey = (e) => { if (e.key === 'Enter' && first.tagName !== 'TEXTAREA') commit(); };
  els.forEach((e) => {
    e.addEventListener(ev === 'blur' ? 'focusout' : ev, commit);
    if (ev === 'blur') e.addEventListener('keydown', onKey);
  });
  return {
    flush: commit,
    destroy() {
      els.forEach((e) => { e.removeEventListener(ev === 'blur' ? 'focusout' : ev, commit); e.removeEventListener('keydown', onKey); });
      tick.remove(); err.remove();
    },
  };
}

const saveButtons = (root) => [...root.querySelectorAll('button.btn-primary[id*="save"]')].filter((b) => !b.closest('.dirty-bar'));
const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

// Only fields that a Save button follows count: that keeps ban, search and other action forms out.
const snapshot = (root, only) => {
  const out = {};
  const saves = saveButtons(root);
  root.querySelectorAll('input, select, textarea').forEach((el, n) => {
    if (el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.closest('.dirty-bar') || (only && !el.matches(only)) || !saves.some((b) => before(el, b))) return;
    const key = (el.id || el.name || `#${n}`) + (el.type === 'radio' ? `:${el.value}` : '');
    out[key] = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value;
  });
  return out;
};

let tracked = null;

// Forms that create or edit one thing keep their own Save button. This adds the "Unsaved changes" bar with
// Discard (the screen redraws from stored data) and Save (presses the form's own button), and makes
// guardLeave() ask before the settings dialog is closed or another tab opened with edits pending.
export function trackDirty(root, { saveBtn, onDiscard, extra = () => ({}), baseExtra, only }) {
  const read = () => ({ ...snapshot(root, only), ...extra() });
  const model = createDirtyForm({ read, save: async () => {}, initial: baseExtra ? { ...snapshot(root, only), ...baseExtra } : undefined });
  const bar = document.createElement('div');
  bar.className = 'dirty-bar';
  bar.hidden = true;
  bar.innerHTML = `<span>${t('common.unsavedChanges')}</span><span class="dirty-bar-actions"><button type="button" class="btn btn-ghost" data-discard>${t('common.discard')}</button><button type="button" class="btn btn-primary" data-save>${t('common.save')}</button></span>`;
  root.appendChild(bar);
  const refresh = () => { bar.hidden = !model.isDirty(); };
  let last = null;
  const touched = (e) => { last = e.target; refresh(); };
  root.addEventListener('input', touched);
  root.addEventListener('change', touched);
  // Screens that fetch first and draw later (or redraw after a save) replace their fields: start over from the new ones.
  const fields = () => [...root.querySelectorAll('input, select, textarea')].filter((el) => !el.closest('.dirty-bar') && (!only || el.matches(only)));
  let seen = fields();
  const watcher = new MutationObserver(() => {
    const now = fields();
    if (now.length === seen.length && now.every((el, i) => el === seen[i])) return;
    seen = now;
    if (!bar.isConnected) root.appendChild(bar);
    model.markClean();
    refresh();
  });
  watcher.observe(root, { childList: true, subtree: true });
  // With several Save buttons in one screen (call settings), the one after the field that was changed
  const nextPrimary = () => {
    const buttons = saveButtons(root);
    if (!last) return buttons[0];
    return buttons.find((b) => before(last, b)) || buttons.at(-1);
  };
  bar.querySelector('[data-discard]').addEventListener('click', () => { tracked = null; onDiscard(); });
  bar.querySelector('[data-save]').addEventListener('click', () => {
    const btn = !saveBtn ? nextPrimary() : typeof saveBtn === 'function' ? saveBtn() : root.querySelector(saveBtn);
    btn?.click();
    // A save that redraws the screen replaces this bar; one that stays put is clean again unless it failed.
    setTimeout(() => {
      if (!root.isConnected || !bar.isConnected) return;
      const failed = [...root.querySelectorAll('.error-text')].some((e) => e.textContent.trim());
      if (!failed) { model.markClean(); refresh(); }
    }, 1200);
  });
  const entry = { isDirty: () => root.isConnected && model.isDirty() };
  tracked = entry;
  return entry;
}

// true when it is fine to leave: nothing pending, or the user chose to throw the edits away
export function guardLeave() {
  if (!tracked || !tracked.isDirty()) { tracked = null; return true; }
  if (window.confirm(t('common.discardPrompt'))) { tracked = null; return true; }
  return false;
}
