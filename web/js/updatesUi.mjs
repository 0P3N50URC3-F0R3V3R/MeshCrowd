// The "Updates" block of the profile settings, shared by the desktop clients and the Android app.
// `adapter` is { get, set, check, apply } over the native bridge.
export async function renderUpdatesSection(container, adapter, t, escapeHtml = (s) => s) {
  const info = await adapter.get();
  if (!info || !info.supported) { container.innerHTML = ''; return; }
  const last = info.lastCheck ? new Date(info.lastCheck).toLocaleString() : t('updates.never');
  container.innerHTML = `
    <h2>${escapeHtml(t('updates.heading'))}</h2>
    <div class="hint">${escapeHtml(t('updates.currentVersion', { version: info.version }))} · ${escapeHtml(t('updates.lastCheck', { when: last }))}</div>
    <label class="checkbox-row">
      <input type="checkbox" id="f-upd-auto" ${info.enabled ? 'checked' : ''}>
      <span>${escapeHtml(t('updates.autoCheck'))}</span>
    </label>
    <div class="field">
      <button class="btn btn-secondary" id="f-upd-check">${escapeHtml(t('updates.checkNow'))}</button>
      <button class="btn btn-primary" id="f-upd-install" hidden>${escapeHtml(t('updates.install'))}</button>
      <div class="hint" id="f-upd-result"></div>
    </div>`;
  const result = container.querySelector('#f-upd-result');
  const check = container.querySelector('#f-upd-check');
  const install = container.querySelector('#f-upd-install');
  container.querySelector('#f-upd-auto').addEventListener('change', (e) => adapter.set({ enabled: e.target.checked }));
  check.addEventListener('click', async () => {
    check.disabled = true; install.hidden = true;
    result.textContent = t('updates.checking');
    try {
      const res = await adapter.check();
      if (res.status === 'available') { result.textContent = t('updates.available', { version: res.candidate.version }); install.hidden = false; }
      else if (res.status === 'rate-limited' && res.retryAt) result.textContent = t('updates.rateLimited', { time: new Date(res.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      else result.textContent = res.status === 'up-to-date' ? t('updates.upToDate') : t('updates.checkFailed');
    } catch { result.textContent = t('updates.checkFailed'); }
    check.disabled = false;
  });
  install.addEventListener('click', async () => { install.disabled = true; try { await adapter.apply(); } catch { /* the app reports failures itself */ } install.disabled = false; });
}
