import { api } from '../api.js';
import { icons } from '../icons.js';
import { state } from '../state.js';
import { escapeHtml, formatTimestamp, apiErrorMessage, toast, refocusInput, formatBytes, linkifyPlain } from '../utils.js';
import { openNotesCustomize } from '../notesLabel.js';
import { confirmModal, openModal, openContextMenu } from './modal.js';
import { openRef } from '../saveToNotes.js';
import { getNotesKey, encryptNote, decryptNote, encryptBytes, decryptBytes, newFileTag, packNote, unpackNote } from '../e2ee/notes.js';
import { t } from '../i18n.js';
import { openEmojiPicker } from './emojiPicker.js';
import { paintMeter, openNotesStorage } from './notesStorage.js';
import { checklistHtml, openChecklistForm } from '../checklist.js';

const toCard = (n) => ({ id: n.id, sortMode: n.body.checklistSort, items: n.body.checklist.map((i) => ({ id: i.id, label: i.text, checked: !!i.checked })) });
const noteOpenPanel = ({ title, html, onMount }) => openModal({ title, render(body, close) { body.innerHTML = html; onMount(body, close); } });

const MAX_FILES = 5;
const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
// What a note's ciphertext is bound to. New notes use 0/0; notes written in a former Notes channel keep its ids.
const NEW_NOTE = { serverId: 0, channelId: 0 };

// Personal encrypted notes: one private space per user, reachable from every channel column,
// decrypted here with a key derived from their Passport seed. The server holds ciphertext only,
// attachments included — name/type/size live inside the encrypted note body.
export function mountNotes(container) {
  let notes = [];
  let key = null;
  let editingId = null;
  let draftFiles = [];
  let draftChecklist = null;
  let draftChecklistTitle = '';
  let draftChecklistSort = '';
  const pendingFiles = [];
  let destroyed = false;
  const imageUrls = new Map();
  let hasMore = false;
  let loadingOlder = false;
  const PAGE = 100;

  container.innerHTML = `
    <div class="notes-view" style="flex:1;display:flex;flex-direction:column;min-height:0">
      <button type="button" class="notes-quota" id="notes-quota" title="${escapeHtml(t('notes.storageTitle'))}" hidden></button>
      <div style="display:flex;justify-content:flex-end;padding:4px 12px 0"><button type="button" class="btn-icon" id="notes-customize" title="${escapeHtml(t('notes.customizeTitle'))}">${icons.edit(14)}</button></div>
      <div class="notes-list" id="notes-list" style="flex:1;overflow-y:auto;padding:16px"></div>
      <div class="notes-composer" id="notes-composer" style="padding:12px 16px;border-top:1px solid var(--border-subtle)">
        <div id="notes-draft-files" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px"></div>
        <div class="notes-composer-row" style="display:flex;gap:8px;align-items:flex-end">
          <button class="btn btn-secondary" id="notes-attach" title="${escapeHtml(t('notes.attachTitle'))}">${icons.paperclip(16)}</button>
          <input type="file" id="notes-file-input" multiple style="display:none">
          <button class="btn btn-secondary" id="notes-emoji" title="${escapeHtml(t('serverSettings.navEmoji'))}">${icons.smile(16)}</button>
          <button class="btn btn-secondary" id="notes-checklist" title="${escapeHtml(t('checklist.createTitle'))}">${icons.check(16)}</button>
          <textarea class="textarea" id="notes-input" rows="2" maxlength="4000" style="flex:1;resize:none" placeholder="${escapeHtml(t('notes.placeholder'))}"></textarea>
          <button class="btn btn-primary" id="notes-send">${t('notes.saveButton')}</button>
        </div>
      </div>
    </div>`;

  const listEl = container.querySelector('#notes-list');
  container.querySelector('#notes-customize').addEventListener('click', openNotesCustomize);
  const input = container.querySelector('#notes-input');
  const sendBtn = container.querySelector('#notes-send');
  const fileInput = container.querySelector('#notes-file-input');
  const draftEl = container.querySelector('#notes-draft-files');
  const quotaEl = container.querySelector('#notes-quota');
  let usage = null;

  function setUsage(next) {
    usage = next;
    if (!destroyed) paintMeter(quotaEl, usage);
  }
  const refreshUsage = () => api.notesStorage().then(setUsage).catch(() => {});
  const discardUpload = (id) => api.deleteNoteFile(id).then(refreshUsage).catch(() => {});
  quotaEl.addEventListener('click', () => openNotesStorage({
    onPurged(next) {
      setUsage(next);
      if (destroyed) return;
      editingId = null; draftFiles = []; draftChecklist = null; draftChecklistTitle = ''; draftChecklistSort = ''; input.value = '';
      sendBtn.textContent = t('notes.saveButton');
      notes = []; hasMore = false; renderDraft(); render();
    },
  }));

  init();

  async function init() {
    refreshUsage();
    key = await getNotesKey(state.me);
    if (destroyed) return;
    if (!key) {
      listEl.innerHTML = `<div class="empty-state"><p>${t('notes.noKey')}</p></div>`;
      container.querySelector('#notes-composer').style.display = 'none';
      return;
    }
    try {
      const res = await api.listNotes();
      notes = await decryptAll(res.notes);
      hasMore = res.notes.length >= PAGE;
    } catch (err) {
      listEl.innerHTML = `<p style="color:var(--danger)">${escapeHtml(apiErrorMessage(err, t('notes.loadError')))}</p>`;
      return;
    }
    render(true);
  }

  const scopeFor = (n) => `${location.origin}|${n.serverId}|${state.me.id}`;
  const decryptAll = (rows) => Promise.all(rows.map(async (n) => ({ ...n, body: unpackNote(await decryptNote(key, n.channelId, n, scopeFor(n))) })));
  const encryptFor = (n, plain) => encryptNote(key, n.channelId, plain, scopeFor(n));

  async function loadOlder() {
    if (!hasMore || loadingOlder || !notes.length) return;
    loadingOlder = true;
    try {
      const res = await api.listNotes(notes[0].id);
      hasMore = res.notes.length >= PAGE;
      const older = await decryptAll(res.notes);
      if (destroyed) return;
      const prevHeight = listEl.scrollHeight;
      notes = [...older, ...notes];
      render(false);
      listEl.scrollTop = listEl.scrollHeight - prevHeight;
    } catch (err) {
      toast(apiErrorMessage(err, t('notes.loadError')), { type: 'error' });
    } finally { loadingOlder = false; }
  }
  listEl.addEventListener('scroll', () => { if (listEl.scrollTop < 40) loadOlder(); });

  async function fetchPlain(n, file) {
    const blob = await api.downloadNoteFile(file.id);
    return decryptBytes(key, n.channelId, blob, file.fk ? { scope: scopeFor(n), fk: file.fk } : undefined);
  }

  const isInlineImage = (f) => INLINE_IMAGE_TYPES.has(f.type) && f.size <= 8 * 1024 * 1024;

  async function saveFile(n, file) {
    try {
      const bytes = await fetchPlain(n, file);
      if (!bytes) throw new Error('decrypt');
      const blob = new Blob([bytes], { type: file.type || 'application/octet-stream' });
      // The Android WebView's blob: download hook re-fetches the blob, which the CSP blocks; hand the bytes to the app directly.
      if (typeof window.MeshCrowdAndroid?.saveFile === 'function') {
        const b64 = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
          fr.onerror = reject;
          fr.readAsDataURL(blob);
        });
        if (!window.MeshCrowdAndroid.saveFile(b64, file.name, blob.type)) throw new Error('save');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      toast(apiErrorMessage(err, t('notes.fileError')), { type: 'error' });
    }
  }

  async function showInlineImage(n, file, imgEl) {
    try {
      let url = imageUrls.get(file.id);
      if (!url) {
        const bytes = await fetchPlain(n, file);
        if (!bytes || destroyed) return;
        url = URL.createObjectURL(new Blob([bytes], { type: file.type }));
        imageUrls.set(file.id, url);
      }
      imgEl.src = url;
      imgEl.style.display = '';
    } catch { /* the download chip still works */ }
  }

  function render(scrollDown) {
    if (destroyed) return;
    if (notes.length === 0) {
      listEl.innerHTML = `<div class="channel-intro"><div class="intro-icon">${icons.book(34)}</div><h2>${escapeHtml(t('notes.defaultName'))}</h2><p>${t('notes.emptyState')}</p></div>`;
      return;
    }
    listEl.innerHTML = notes.map((n) => `
      <div class="note-entry" data-id="${n.id}" style="padding:8px 10px;margin-bottom:8px;border-radius:var(--radius-md);background:var(--bg-hover)">
        <div style="display:flex;gap:8px;align-items:center;color:var(--text-muted);font-size:12px">
          <span>${escapeHtml(formatTimestamp(n.createdAt))}${n.editedAt ? ` · ${t('notes.edited')}` : ''}</span>
          <span style="flex:1"></span>
          <button class="btn-icon" data-edit title="${t('notes.editTitle')}">${icons.edit(14)}</button>
          <button class="btn-icon" data-del title="${t('notes.deleteTitle')}">${icons.trash(14)}</button>
        </div>
        <div class="note-ref" style="display:none"></div>
        <div class="note-text" style="white-space:pre-wrap;word-break:break-word"></div>
        <div class="note-checklist"></div>
        <div class="note-files" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px"></div>
      </div>`).join('');
    listEl.querySelectorAll('.note-entry').forEach((el) => {
      const n = notes.find((x) => x.id === Number(el.dataset.id));
      const textEl = el.querySelector('.note-text');
      const filesEl = el.querySelector('.note-files');
      if (n.body === null) {
        textEl.textContent = t('notes.undecryptable'); textEl.style.fontStyle = 'italic'; textEl.style.color = 'var(--text-muted)';
      } else {
        textEl.innerHTML = linkifyPlain(n.body.text);
        if (n.body.checklist?.length) el.querySelector('.note-checklist').innerHTML = checklistHtml(toCard(n), state.me.id, 'edit', n.body.checklistTitle || '');
        if (n.body.ref) {
          const refEl = el.querySelector('.note-ref');
          refEl.style.cssText = 'margin:4px 0;padding:4px 8px;border-left:3px solid var(--brand);font-size:12px;color:var(--text-muted);cursor:pointer';
          refEl.textContent = t('notes.savedFrom', { author: n.body.ref.author, date: formatTimestamp(n.body.ref.postedAt) });
          refEl.title = t('notes.openOriginal');
          refEl.addEventListener('click', () => openOriginal(n.body.ref));
        }
        for (const f of n.body.files) {
          const chip = document.createElement('div');
          chip.style.cssText = 'display:flex;flex-direction:column;gap:4px;align-items:flex-start';
          if (isInlineImage(f)) {
            const img = document.createElement('img');
            img.style.cssText = 'display:none;max-width:320px;max-height:240px;border-radius:var(--radius-md);cursor:pointer';
            img.alt = f.name;
            img.addEventListener('click', () => saveFile(n, f));
            chip.appendChild(img);
            showInlineImage(n, f, img);
          }
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'btn btn-secondary btn-sm';
          btn.innerHTML = `${icons.download(14)} `;
          btn.append(`${f.name} (${formatBytes(f.size)})`);
          btn.addEventListener('click', () => saveFile(n, f));
          chip.appendChild(btn);
          filesEl.appendChild(chip);
        }
      }
      el.querySelector('[data-edit]').addEventListener('click', () => startEdit(n));
      el.querySelector('[data-del]').addEventListener('click', () => confirmModal({
        title: t('notes.deleteTitle'), message: t('notes.deleteMessage'), confirmLabel: t('notes.deleteTitle'),
        onConfirm: async () => {
          try { await api.deleteNote(n.id); refreshUsage(); notes = notes.filter((x) => x.id !== n.id); if (editingId === n.id) cancelEdit(); render(); }
          catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
        },
      }));
    });
    if (scrollDown) listEl.scrollTop = listEl.scrollHeight;
  }

  async function persistChecklist(n, checklist, title = n.body.checklistTitle || '', sort = n.body.checklistSort || '') {
    try {
      const files = n.body.files.map(({ id, name, type, size, fk }) => ({ id, name, type, size, ...(fk ? { fk } : {}) }));
      const payload = { ...(await encryptFor(n, packNote(n.body.text, files, n.body.ref, checklist, title, sort))), fileIds: files.map((f) => f.id) };
      const { note } = await api.updateNote(n.id, payload);
      const idx = notes.findIndex((x) => x.id === n.id);
      if (idx !== -1) notes[idx] = { ...note, body: { ...n.body, checklist, checklistTitle: title, checklistSort: sort || undefined } };
      refreshUsage();
      render();
    } catch (err) { toast(apiErrorMessage(err, t('notes.saveError')), { type: 'error' }); }
  }

  listEl.addEventListener('click', (e) => {
    const entry = e.target.closest('.note-entry');
    if (!entry || !e.target.closest('.note-checklist')) return;
    const n = notes.find((x) => x.id === Number(entry.dataset.id));
    if (!n?.body?.checklist) return;
    const toggle = e.target.closest('[data-cl-toggle]');
    if (toggle) return persistChecklist(n, n.body.checklist.map((i) => (String(i.id) === toggle.dataset.clToggle ? { ...i, checked: !i.checked } : i)));
    if (e.target.closest('[data-cl-edit]')) editNoteChecklist(n);
  });
  listEl.addEventListener('cl-reorder', (e) => {
    e.preventDefault();
    const n = notes.find((x) => x.id === Number(e.target.closest('.note-entry')?.dataset.id));
    if (!n?.body?.checklist) return;
    const byId = new Map(n.body.checklist.map((i) => [String(i.id), i]));
    const next = e.detail.ids.map((id) => byId.get(id)).filter(Boolean);
    if (next.length === n.body.checklist.length) persistChecklist(n, next);
  });
  // Right click on a computer, long press on a phone.
  listEl.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('.note-checklist')) return;
    const n = notes.find((x) => x.id === Number(e.target.closest('.note-entry')?.dataset.id));
    if (!n?.body?.checklist) return;
    e.preventDefault();
    openContextMenu(e.clientX, e.clientY, [{ label: t('checklist.editTitle'), icon: icons.edit, onClick: () => editNoteChecklist(n) }]);
  });
  const editNoteChecklist = (n) => openChecklistForm({ openPanel: noteOpenPanel, mode: 'local', items: n.body.checklist, title: n.body.checklistTitle || '', sortMode: n.body.checklistSort, onSave: (items, title, sort) => persistChecklist(n, items, title, sort) });

  async function openOriginal(ref) {
    let exists = false;
    try { exists = (await api.messageExists(ref.messageId)).exists; } catch (err) { return toast(apiErrorMessage(err), { type: 'error' }); }
    if (exists) return openRef(ref);
    openModal({
      title: t('notes.originalGoneTitle'),
      render(body, close) {
        body.innerHTML = `<p>${escapeHtml(t('notes.originalGoneBody', { author: ref.author, date: formatTimestamp(ref.postedAt) }))}</p><button class="btn btn-primary" id="note-gone-ok">${t('common.ok')}</button>`;
        body.querySelector('#note-gone-ok').addEventListener('click', close);
      },
    });
  }

  function renderDraft() {
    draftEl.innerHTML = '';
    if (draftChecklist?.length) {
      const chip = document.createElement('span');
      chip.className = 'pill-static';
      chip.style.cssText = 'display:inline-flex;gap:6px;align-items:center';
      chip.append(t('checklist.noteChip', { n: draftChecklist.length }));
      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'btn-icon'; rm.innerHTML = icons.x(12);
      rm.addEventListener('click', () => { draftChecklist = null; draftChecklistTitle = ''; draftChecklistSort = ''; renderDraft(); });
      chip.appendChild(rm);
      draftEl.appendChild(chip);
    }
    draftFiles.forEach((f, i) => {
      const chip = document.createElement('span');
      chip.className = 'pill-static';
      chip.style.cssText = 'display:inline-flex;gap:6px;align-items:center';
      chip.append(`${f.name} (${formatBytes(f.size)})`);
      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'btn-icon'; rm.innerHTML = icons.x(12);
      rm.addEventListener('click', () => removeDraft(i));
      chip.appendChild(rm);
      draftEl.appendChild(chip);
    });
    for (const p of pendingFiles) {
      const row = document.createElement('div');
      row.className = 'upload-progress';
      const label = p.pct === null ? t('notes.encryptingFile', { name: p.name }) : t('notes.uploadingFile', { name: p.name, pct: Math.round(p.pct * 100) });
      row.innerHTML = `<div class="up-bar"><i style="width:${Math.round((p.pct ?? 0) * 100)}%"></i></div><div class="msg-edit-hint">${escapeHtml(label)}</div>`;
      draftEl.appendChild(row);
    }
  }

  function removeDraft(i) {
    const [f] = draftFiles.splice(i, 1);
    // Uploaded but never attached: free the server copy right away. Files of a note being edited are
    // only released once the edit is saved.
    if (f && !f.attached) discardUpload(f.id);
    renderDraft();
  }

  fileInput.addEventListener('change', () => {
    const picked = [...fileInput.files];
    fileInput.value = '';
    addFiles(picked);
  });

  // Text drags keep the browser default, so they can still be dropped into the textarea.
  const viewEl = container.querySelector('.notes-view');
  const hasFiles = (e) => !!e.dataTransfer?.types?.includes('Files');
  viewEl.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  viewEl.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (key) addFiles([...e.dataTransfer.files]);
  });

  async function addFiles(picked) {
    const maxBytes = (state.config.maxUploadMb || 25) * 1024 * 1024;
    for (const file of picked) {
      if (draftFiles.length >= MAX_FILES) { toast(t('notes.tooManyFiles', { count: MAX_FILES }), { type: 'error' }); break; }
      if (file.size > maxBytes) { toast(t('notes.fileTooLarge', { name: file.name, mb: state.config.maxUploadMb || 25 }), { type: 'error' }); continue; }
      if (usage && usage.used + file.size > usage.limit) { toast(t('notes.storageNoRoom', { name: file.name, free: formatBytes(Math.max(0, usage.limit - usage.used)) }), { type: 'error' }); continue; }
      const pending = { name: file.name, pct: null };
      pendingFiles.push(pending);
      renderDraft();
      // The file is bound to the note it goes into, which for an edit may be an older one.
      const target = editingId;
      const ctx = notes.find((n) => n.id === target) || NEW_NOTE;
      try {
        await new Promise((r) => setTimeout(r, 0));
        const fk = newFileTag();
        const blob = await encryptBytes(key, ctx.channelId, new Uint8Array(await file.arrayBuffer()), { scope: scopeFor(ctx), fk });
        pending.pct = 0;
        renderDraft();
        const { file: up } = await api.uploadNoteFile(blob, (pct) => { pending.pct = pct; renderDraft(); });
        pendingFiles.splice(pendingFiles.indexOf(pending), 1);
        if (destroyed) { api.deleteNoteFile(up.id).catch(() => {}); return; }
        if (editingId !== target) { discardUpload(up.id); renderDraft(); continue; }
        draftFiles.push({ id: up.id, name: file.name, type: file.type || 'application/octet-stream', size: file.size, fk });
        renderDraft();
        await refreshUsage();
      } catch (err) {
        const at = pendingFiles.indexOf(pending);
        if (at >= 0) pendingFiles.splice(at, 1);
        renderDraft();
        toast(apiErrorMessage(err, t('notes.fileError')), { type: 'error' });
      }
    }
  }
  container.querySelector('#notes-attach').addEventListener('click', () => fileInput.click());
  container.querySelector('#notes-checklist').addEventListener('click', () => {
    openChecklistForm({ openPanel: noteOpenPanel, mode: 'local', items: draftChecklist || [], title: draftChecklistTitle, sortMode: draftChecklistSort, onSave: (items, title, sort) => { draftChecklist = items; draftChecklistTitle = title; draftChecklistSort = sort; renderDraft(); } });
  });
  const emojiBtn = container.querySelector('#notes-emoji');
  emojiBtn.addEventListener('click', () => {
    openEmojiPicker(emojiBtn, (emoji) => {
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
      input.setSelectionRange(start + emoji.length, start + emoji.length);
    }, [], () => input.focus());
  });

  function startEdit(n) {
    if (n.body === null) return;
    for (const f of draftFiles) if (!f.attached) discardUpload(f.id);
    editingId = n.id; input.value = n.body.text;
    draftFiles = n.body.files.map((f) => ({ ...f, attached: true }));
    draftChecklist = n.body.checklist || null; draftChecklistTitle = n.body.checklistTitle || ''; draftChecklistSort = n.body.checklistSort || '';
    renderDraft(); input.focus(); sendBtn.textContent = t('notes.updateButton');
  }
  function cancelEdit() {
    for (const f of draftFiles) if (!f.attached) discardUpload(f.id);
    editingId = null; draftFiles = []; draftChecklist = null; draftChecklistTitle = ''; draftChecklistSort = ''; input.value = ''; renderDraft(); sendBtn.textContent = t('notes.saveButton');
  }

  async function submit() {
    const text = input.value.trim();
    if ((!text && draftFiles.length === 0 && !draftChecklist?.length) || !key || sendBtn.disabled || pendingFiles.length) return;
    sendBtn.disabled = true;
    try {
      const files = draftFiles.map(({ id, name, type, size, fk }) => ({ id, name, type, size, ...(fk ? { fk } : {}) }));
      const editing = editingId ? notes.find((n) => n.id === editingId) : null;
      const ref = editing?.body?.ref;
      const checklist = draftChecklist?.length ? draftChecklist : undefined;
      const payload = { ...(await encryptFor(editing || NEW_NOTE, packNote(text, files, ref, checklist, draftChecklistTitle, draftChecklistSort))), fileIds: files.map((f) => f.id) };
      const body = { v: 1, text, files, ...(ref ? { ref } : {}), ...(checklist ? { checklist, ...(draftChecklistTitle ? { checklistTitle: draftChecklistTitle } : {}), ...(draftChecklistSort ? { checklistSort: draftChecklistSort } : {}) } : {}) };
      if (editingId) {
        const { note } = await api.updateNote(editingId, payload);
        const idx = notes.findIndex((n) => n.id === editingId);
        if (idx !== -1) notes[idx] = { ...note, body };
        editingId = null; draftFiles = []; draftChecklist = null; draftChecklistTitle = ''; draftChecklistSort = ''; input.value = ''; renderDraft(); sendBtn.textContent = t('notes.saveButton');
        render();
      } else {
        const { note } = await api.createNote(payload);
        notes.push({ ...note, body });
        draftFiles = []; draftChecklist = null; draftChecklistTitle = ''; draftChecklistSort = ''; input.value = ''; renderDraft(); render(true);
      }
    } catch (err) {
      toast(apiErrorMessage(err, t('notes.saveError')), { type: 'error' });
    } finally { sendBtn.disabled = false; refocusInput(input); refreshUsage(); }
  }

  sendBtn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    if (e.key === 'Escape' && editingId) cancelEdit();
  });

  return {
    destroy() {
      destroyed = true;
      for (const u of imageUrls.values()) URL.revokeObjectURL(u);
      for (const f of draftFiles) if (!f.attached) api.deleteNoteFile(f.id).catch(() => {});
    },
  };
}
