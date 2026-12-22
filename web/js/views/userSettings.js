import { bus } from '../bus.js';
import { renderUpdatesSection } from '../updatesUi.mjs';
import { api } from '../api.js';
import { state } from '../state.js';
import { clearCachedIdentity, getVerifiedSeed, cacheSeed, seedMatchesAccount } from '../e2ee/identity.js';
import { generateSeed, deriveKeys, formatPassportId, MIN_PASSPHRASE_LENGTH, MIN_PASSWORD_LENGTH } from '../e2ee/crypto.mjs';
import {
  downloadPassportFile, readFileWithPassphrase, markExported, lastExportedAt, passportBundle, proveWith,
  currentCredential, currentCredentialField, splitCredential, legacyCredential, wrapFor,
} from '../passport/flow.js';
import { icons } from '../icons.js';
import { cropImage } from '../cropEditor.js';
import { renderBio } from '../bioMarkup.mjs';
import { nameColorPickerHtml, wireNameColorPicker, readNameColor, readNameEffect, readNameFx } from '../nameColorPicker.js';
import { bioToolbarHtml, wireBioToolbar } from '../bioEditor.js';
import { avatarHtml, BIO_MAX, colorForId, escapeHtml, toast, apiErrorMessage, bannerStyle, cardStyle, navScroll, restoreNavScroll } from '../utils.js';
import { openAdminPanel } from './admin.js';
import { confirmModal } from './modal.js';
import { nextZIndex } from '../zstack.js';
import { autosave, trackDirty, guardLeave } from '../settingsSaveUi.js';
import { voicePrefs, keyLabel, PTT_DELAY_MAX_MS, ECHO_DB_MIN, ECHO_DB_MAX } from '../voicePrefs.js';
import { soundboardPrefs } from '../soundboardPrefs.js';
import { statusEmojiFieldHtml, bindStatusEmojiField } from './statusEmojiField.js';
import { startMicMeter } from '../micMeter.js';
import { notifySound, CUSTOM_MAX_BYTES, CUSTOM_MAX_SECONDS } from '../notifySound.js';
import { keepPlaying, setKeepPlaying } from '../audioCard.js';
import { openThemeEditor } from './themeEditor.js';
import { COLOR_FIELDS, GRADIENT_FIELDS, SIDEBAR_GRADIENT_FIELDS, FONT_LABELS, CHAT_FONT_LABELS, CHAT_SIZE_MIN, CHAT_SIZE_MAX, PRESETS, DEFAULT_THEME, generateCss, parseCss, applyTheme } from '../theme.js';
import { t } from '../i18n.js';
import { unreadPrefs as unreadPrefsOf } from '../unreadLine.mjs';
import { mountNotifyGridEditor } from './notifyGridEditor.js';

// A function (not a module-level constant) so the labels re-evaluate against the current
// language — see userBar.js's statusOptions() for why a plain top-level array would freeze.
// Reuses the common.status* keys userBar.js already established for this exact vocabulary.
function statusOptions() {
  return [
    { value: 'online', label: t('common.statusOnline'), color: 'var(--green)' },
    { value: 'idle', label: t('common.statusIdle'), color: 'var(--yellow)' },
    { value: 'dnd', label: t('common.statusDnd'), color: 'var(--red)' },
    { value: 'invisible', label: t('common.statusInvisible'), color: 'var(--grey-status)' },
  ];
}

export function openUserSettings(initialTab = 'account') {
  let tab = initialTab;
  let totpStep = 'idle'; // idle | setup (QR shown, awaiting code) | recovery (codes shown once)
  let totpSetupData = null; // { secret, qrDataUrl } while step === 'setup'
  let totpRecoveryCodes = null; // while step === 'recovery'
  const overlay = document.createElement('div');
  overlay.className = 'settings-overlay';
  overlay.style.zIndex = nextZIndex();
  document.body.appendChild(overlay);

  function close() {
    if (!guardLeave()) return;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);

  function render() {
    const me = state.me;
    const navX = navScroll(overlay);
    overlay.innerHTML = `
      <div class="settings-nav">
        <div class="snav-inner">
          <div class="snav-label">${t('userSettings.navLabel')}</div>
          <div class="snav-item ${tab === 'account' ? 'active' : ''}" data-tab="account">${t('userSettings.myAccountTab')}</div>
          <div class="snav-item ${tab === 'status' ? 'active' : ''}" data-tab="status">${t('userSettings.statusTab')}</div>
          <div class="snav-item ${tab === 'notifications' ? 'active' : ''}" data-tab="notifications">${t('userSettings.notificationsTab')}</div>
          <div class="snav-item ${tab === 'voice' ? 'active' : ''}" data-tab="voice">${t('userSettings.voiceVideoTab')}</div>
          <div class="snav-item ${tab === 'appearance' ? 'active' : ''}" data-tab="appearance">${t('userSettings.appearanceTab')}</div>
          <div class="snav-item ${tab === 'privacy' ? 'active' : ''}" data-tab="privacy">${t('userSettings.privacySafetyTab')}</div>
          <div class="snav-item ${tab === 'passport' ? 'active' : ''}" data-tab="passport">${t('passport.tab')}</div>
          <div class="snav-item ${tab === 'devices' ? 'active' : ''}" data-tab="devices">${t('userSettings.devicesTab')}</div>
          ${window.dismeshClient?.onDownloadEvent ? `<div class="snav-item ${tab === 'downloads' ? 'active' : ''}" data-tab="downloads">${t('userSettings.downloadsTab')}</div>` : ''}
          ${window.dismeshClient && !window.dismeshClient.isAndroidWebView ? `<div class="snav-item ${tab === 'app' ? 'active' : ''}" data-tab="app">${t('userSettings.desktopAppTab')}</div>` : ''}
          ${me.isSiteAdmin ? `<div class="snav-label">${t('userSettings.instanceLabel')}</div><div class="snav-item" data-admin>${t('userSettings.adminPanelNav')}</div>` : ''}
          <div class="snav-label"></div>
          <div class="snav-item danger" data-logout>${t('userSettings.logOut')}</div>
        </div>
      </div>
      <div class="settings-content"><div class="sc-inner" id="sc-inner"></div></div>
      <button class="settings-close" id="sc-close">${icons.x(18)}</button>`;

    restoreNavScroll(overlay, navX);
    overlay.querySelectorAll('[data-tab]').forEach((n) => n.addEventListener('click', () => { if (n.dataset.tab !== tab && !guardLeave()) return; tab = n.dataset.tab; render(); }));
    overlay.querySelector('[data-admin]')?.addEventListener('click', () => { close(); openAdminPanel(); });
    overlay.querySelector('[data-logout]').addEventListener('click', doLogout);
    overlay.querySelector('#sc-close').addEventListener('click', close);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });

    const inner = overlay.querySelector('#sc-inner');
    if (tab === 'account') { renderAccount(inner); trackDirty(inner, { saveBtn: '#acc-save', onDiscard: () => render() }); }
    else if (tab === 'status') { renderStatus(inner); trackDirty(inner, { saveBtn: '#status-save', onDiscard: () => render() }); }
    else if (tab === 'notifications') renderNotifications(inner);
    else if (tab === 'voice') renderVoice(inner);
    else if (tab === 'appearance') renderAppearance(inner);
    else if (tab === 'privacy') renderPrivacy(inner);
    else if (tab === 'passport') renderPassport(inner);
    else if (tab === 'devices') renderDevices(inner);
    else if (tab === 'app') renderApp(inner);
    else if (tab === 'downloads') renderDownloads(inner);
  }

  let bannerColorTouched = false;
  let cardColorTouched = false;
  let pendingBannerColor = '';
  let pendingCardColor = '';
  let avatarBgTouched = false;
  let pendingAvatarBg = false;
  let avatarBgColorTouched = false;
  let pendingAvatarBgColor = '';

  function renderAccount(inner) {
    const me = state.me;
    if (!bannerColorTouched) pendingBannerColor = me.bannerColor || '';
    if (!cardColorTouched) pendingCardColor = me.cardColor || '';
    if (!avatarBgTouched) pendingAvatarBg = !!me.avatarBackground;
    if (!avatarBgColorTouched) pendingAvatarBgColor = me.avatarBgColor || '';
    const previewUser = { ...me, bannerColor: pendingBannerColor, cardColor: pendingCardColor, avatarBackground: pendingAvatarBg, avatarBgColor: pendingAvatarBgColor };
    inner.innerHTML = `
      <h2>${t('userSettings.myAccountTab')}</h2>
      <div class="settings-avatar-row">
        <div class="avatar-edit" id="avatar-edit">
          ${avatarHtml(previewUser, 80, true)}
          <div class="overlay-hint">${t('userSettings.changeAvatar')}</div>
        </div>
        <input type="file" id="avatar-input" class="hidden" accept="image/png,image/jpeg,image/gif,image/webp">
        <div>
          <div style="font-weight:700;font-size:18px">${escapeHtml(me.displayName)}</div>
          <div style="color:var(--text-muted);font-size:14px">@${escapeHtml(me.username)}</div>
          ${me.avatarPath ? `<label class="checkbox-row" style="margin-top:8px"><input type="checkbox" id="f-avatar-bg" ${pendingAvatarBg ? 'checked' : ''}><span>${t('userSettings.avatarBackgroundLabel')}</span></label><input type="color" class="theme-color-input" id="f-avatar-bg-color" style="margin-top:6px${pendingAvatarBg ? '' : ';display:none'}" value="${pendingAvatarBgColor || colorForId(me.id)}" title="${t('userSettings.avatarBackgroundColor')}">` : ''}
        </div>
      </div>
      <div class="field">
        <label>${t('userSettings.displayNameLabel')}</label>
        <input class="input" id="f-display" maxlength="32" value="${escapeHtml(me.displayName)}">
      </div>
      <div class="field">
        <label>${t('userSettings.nameColorLabel')}</label>
        ${nameColorPickerHtml(me.nameColor, me.nameEffect, me.nameFx)}
        <div class="hint">${t('userSettings.nameColorHint')}</div>
      </div>
      <div class="field">
        <label style="display:flex;justify-content:space-between;align-items:baseline">${t('userSettings.bioLabel')}<span class="hint" id="f-bio-count" style="margin:0"></span></label>
        ${bioToolbarHtml()}
        <textarea class="textarea" id="f-bio" maxlength="${BIO_MAX}" placeholder="${t('userSettings.bioPlaceholder')}">${escapeHtml(me.bio || '')}</textarea>
      </div>
      <div class="field"><label>${t('userSettings.usernameLabel')}</label><input class="input" value="${escapeHtml(me.username)}" disabled></div>
      <div class="field"><label>${t('userSettings.emailLabel')}</label><input class="input" value="${escapeHtml(me.email || '')}" disabled></div>
      <div class="divider"></div>
      <h2>${t('userSettings.profileCardHeading')}</h2>
      <div class="field">
        <label>${t('userSettings.bannerLabel')}</label>
        <div style="display:flex;align-items:center;gap:8px">
          <input type="color" class="theme-color-input" id="f-banner-color" value="${pendingBannerColor || '#0d9488'}">
          <button class="btn btn-secondary" id="banner-upload-btn" type="button">${t('userSettings.uploadImageButton')}</button>
          <input type="file" id="banner-input" class="hidden" accept="image/png,image/jpeg,image/gif,image/webp">
          ${me.bannerPath ? `<button class="btn btn-ghost" id="banner-remove-btn" type="button">${t('userSettings.removeImageButton')}</button>` : ''}
        </div>
      </div>
      <div class="field">
        <label>${t('userSettings.cardBackgroundLabel')}</label>
        <div style="display:flex;align-items:center;gap:8px">
          <input type="color" class="theme-color-input" id="f-card-color" value="${pendingCardColor || '#2b2d31'}">
          <button class="btn btn-secondary" id="card-upload-btn" type="button">${t('userSettings.uploadImageButton')}</button>
          <input type="file" id="card-input" class="hidden" accept="image/png,image/jpeg,image/gif,image/webp">
          ${me.cardPath ? `<button class="btn btn-ghost" id="card-remove-btn" type="button">${t('userSettings.removeImageButton')}</button>` : ''}
        </div>
      </div>
      <div class="error-text" id="acc-err"></div>
      <button class="btn btn-primary" id="acc-save">${t('userSettings.saveChangesButton')}</button>
      <button class="btn btn-secondary" id="acc-view-stranger" type="button">${t('profile.viewAsStrangerMenuItem')}</button>
      <button class="btn btn-secondary" id="acc-sync-devices" type="button" title="${escapeHtml(t('userSync.syncDevicesHint'))}">${t('userSync.syncDevicesButton')}</button>

      <div class="profile-preview" id="acc-preview">
        <div class="pp-banner" id="pp-banner-preview" style="${bannerStyle(previewUser)}"></div>
        <div class="pp-body" id="pp-body-preview" style="${cardStyle(previewUser)}">
          ${avatarHtml(previewUser, 68, true).replace('class="avatar', 'class="avatar pp-avatar').replace('avatar-fallback', 'avatar-fallback pp-avatar')}
          <div class="pp-name">${escapeHtml(me.displayName)}</div>
          <div class="pp-username">@${escapeHtml(me.username)}</div>
          <div class="pp-bio" id="pp-bio-preview">${renderBio(me.bio || '')}</div>
        </div>
      </div>`;

    inner.querySelector('#avatar-edit').addEventListener('click', () => inner.querySelector('#avatar-input').click());
    inner.querySelector('#avatar-input').addEventListener('change', async (e) => {
      const picked = e.target.files[0];
      e.target.value = '';
      if (!picked) return;
      try {
        const file = await cropImage(picked, 'avatar', { user: me });
        if (!file) return;
        const res = await api.uploadAvatar(file);
        state.me.avatarPath = res.avatarPath;
        bus.emit('state:me');
        render();
      } catch (err) {
        toast(apiErrorMessage(err, t('userSettings.couldNotUploadAvatar')), { type: 'error' });
      }
    });

    inner.querySelector('#f-avatar-bg')?.addEventListener('change', (e) => {
      avatarBgTouched = true;
      pendingAvatarBg = e.target.checked;
      const colorInput = inner.querySelector('#f-avatar-bg-color');
      if (colorInput) colorInput.style.display = pendingAvatarBg ? '' : 'none';
      const pv = { ...me, avatarBackground: pendingAvatarBg, avatarBgColor: pendingAvatarBgColor };
      inner.querySelector('#avatar-edit .avatar').outerHTML = avatarHtml(pv, 80, true);
      inner.querySelector('#pp-body-preview .pp-avatar').outerHTML = avatarHtml(pv, 68, true).replace('class="avatar', 'class="avatar pp-avatar').replace('avatar-fallback', 'avatar-fallback pp-avatar');
    });

    inner.querySelector('#f-avatar-bg-color')?.addEventListener('input', (e) => {
      avatarBgColorTouched = true;
      pendingAvatarBgColor = e.target.value;
      const pv = { ...me, avatarBackground: pendingAvatarBg, avatarBgColor: pendingAvatarBgColor };
      inner.querySelector('#avatar-edit .avatar').outerHTML = avatarHtml(pv, 80, true);
      inner.querySelector('#pp-body-preview .pp-avatar').outerHTML = avatarHtml(pv, 68, true).replace('class="avatar', 'class="avatar pp-avatar').replace('avatar-fallback', 'avatar-fallback pp-avatar');
    });

    const bioInput = inner.querySelector('#f-bio');
    const bioCount = inner.querySelector('#f-bio-count');
    const paintBioCount = () => { const n = [...bioInput.value].length; bioCount.textContent = `${n}/${BIO_MAX}`; bioCount.style.color = n >= BIO_MAX ? 'var(--danger)' : ''; };
    paintBioCount();
    const onBioChange = () => { inner.querySelector('#pp-bio-preview').innerHTML = renderBio(bioInput.value); paintBioCount(); };
    bioInput.addEventListener('input', onBioChange);
    wireBioToolbar(inner.querySelector('.bio-toolbar'), bioInput, onBioChange);
    wireNameColorPicker(inner);

    inner.querySelector('#f-banner-color').addEventListener('input', (e) => {
      bannerColorTouched = true;
      pendingBannerColor = e.target.value;
      inner.querySelector('#pp-banner-preview').setAttribute('style', bannerStyle({ ...me, bannerColor: pendingBannerColor }));
    });
    inner.querySelector('#f-card-color').addEventListener('input', (e) => {
      cardColorTouched = true;
      pendingCardColor = e.target.value;
      inner.querySelector('#pp-body-preview').setAttribute('style', cardStyle({ ...me, cardColor: pendingCardColor }));
    });

    inner.querySelector('#banner-upload-btn').addEventListener('click', () => inner.querySelector('#banner-input').click());
    inner.querySelector('#banner-input').addEventListener('change', async (e) => {
      const picked = e.target.files[0];
      e.target.value = '';
      if (!picked) return;
      try {
        const file = await cropImage(picked, 'banner', { user: me });
        if (!file) return;
        const res = await api.uploadBanner(file);
        state.me.bannerPath = res.bannerPath;
        bus.emit('state:me');
        render();
      } catch (err) { toast(apiErrorMessage(err, t('userSettings.couldNotUploadBanner')), { type: 'error' }); }
    });
    inner.querySelector('#banner-remove-btn')?.addEventListener('click', async () => {
      try {
        await api.deleteBanner();
        state.me.bannerPath = null;
        bus.emit('state:me');
        render();
      } catch (err) { toast(apiErrorMessage(err, t('userSettings.couldNotRemoveBanner')), { type: 'error' }); }
    });

    inner.querySelector('#card-upload-btn').addEventListener('click', () => inner.querySelector('#card-input').click());
    inner.querySelector('#card-input').addEventListener('change', async (e) => {
      const picked = e.target.files[0];
      e.target.value = '';
      if (!picked) return;
      try {
        const file = await cropImage(picked, 'card', { user: me });
        if (!file) return;
        const res = await api.uploadCard(file);
        state.me.cardPath = res.cardPath;
        bus.emit('state:me');
        render();
      } catch (err) { toast(apiErrorMessage(err, t('userSettings.couldNotUploadCard')), { type: 'error' }); }
    });
    inner.querySelector('#card-remove-btn')?.addEventListener('click', async () => {
      try {
        await api.deleteCard();
        state.me.cardPath = null;
        bus.emit('state:me');
        render();
      } catch (err) { toast(apiErrorMessage(err, t('userSettings.couldNotRemoveCard')), { type: 'error' }); }
    });

    inner.querySelector('#acc-sync-devices').addEventListener('click', async () => {
      try { await api.syncDevices(); toast(t('userSync.syncDevicesDone')); } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
    });

    inner.querySelector('#acc-view-stranger').addEventListener('click', async (e) => {
      const { openProfileModal } = await import('./profile.js');
      openProfileModal(state.me.id, { anchor: e.currentTarget, asStranger: true });
    });

    inner.querySelector('#acc-save').addEventListener('click', async () => {
      const displayName = inner.querySelector('#f-display').value.trim();
      const bio = bioInput.value;
      const errBox = inner.querySelector('#acc-err');
      errBox.textContent = '';
      const payload = { displayName, bio, nameColor: readNameColor(inner), nameEffect: readNameEffect(inner), nameFx: readNameFx(inner) };
      if (bannerColorTouched) payload.bannerColor = pendingBannerColor;
      if (cardColorTouched) payload.cardColor = pendingCardColor;
      if (avatarBgTouched) payload.avatarBackground = pendingAvatarBg;
      if (avatarBgColorTouched) payload.avatarBgColor = pendingAvatarBgColor;
      try {
        const res = await api.updateMe(payload);
        Object.assign(state.me, res.user);
        bannerColorTouched = false;
        cardColorTouched = false;
        avatarBgTouched = false;
        avatarBgColorTouched = false;
        bus.emit('state:me');
        toast(t('userSettings.profileUpdated'));
      } catch (err) {
        errBox.textContent = apiErrorMessage(err, t('userSettings.couldNotSaveChanges'));
      }
    });
  }

  function renderStatus(inner) {
    const me = state.me;
    inner.innerHTML = `
      <h2>${t('userSettings.statusTab')}</h2>
      <div class="field">
        <label>${t('userSettings.onlineStatusLabel')}</label>
        <div class="status-picker" id="status-picker">
          ${statusOptions().map((opt) => `
            <div class="status-option ${me.status === opt.value ? 'selected' : ''}" data-status="${opt.value}">
              <span class="dot-lg" style="background:${opt.color}"></span>
              <span class="label">${opt.label}</span>
              <span class="check">${icons.check(16)}</span>
            </div>`).join('')}
        </div>
      </div>
      <div class="divider"></div>
      <div class="field">
        <label>${t('userSettings.customStatusLabel')}</label>
        <div style="display:flex;gap:8px;align-items:center">
          ${statusEmojiFieldHtml('f-emoji', me.customStatusEmoji)}
          <input class="input" id="f-status-text" placeholder="${t('userBar.customStatusTextPlaceholder')}" maxlength="128" value="${escapeHtml(me.customStatusText || '')}">
        </div>
        <div class="hint" style="margin-top:8px">${t('userBar.quickPicks')} ${['🎮','💻','🎧','☕','😴','🚀'].map((e) => `<button type="button" class="quick-emoji" data-e="${e}" style="font-size:18px;margin-right:6px">${e}</button>`).join('')}</div>
      </div>
      <div class="divider"></div>
      <div class="field">
        <label>${t('userSettings.autoAwayLabel')}</label>
        <input type="number" class="input" id="f-auto-away" min="0" max="86400" value="${Number(state.uiPrefs.autoAwaySeconds) || 0}" style="max-width:120px">
      </div>
      <button class="btn btn-primary" id="status-save">${t('common.save')}</button>`;

    inner.querySelector('#f-auto-away').addEventListener('change', async (e) => {
      const prev = Number(state.uiPrefs.autoAwaySeconds) || 0;
      try {
        const res = await api.setUiPrefs({ autoAwaySeconds: Number(e.target.value) });
        Object.assign(state.uiPrefs, res.uiPrefs);
        e.target.value = Number(state.uiPrefs.autoAwaySeconds) || 0;
      } catch (err) { e.target.value = prev; toast(apiErrorMessage(err), { type: 'error' }); }
    });

    const setStatusEmoji = bindStatusEmojiField(inner, 'f-emoji');
    inner.querySelectorAll('.quick-emoji').forEach((b) => b.addEventListener('click', () => setStatusEmoji(b.dataset.e)));

    inner.querySelectorAll('[data-status]').forEach((node) => {
      node.addEventListener('click', async () => {
        try {
          await api.setStatus({ status: node.dataset.status });
          state.me.status = node.dataset.status;
          if (node.dataset.status === 'invisible') (await import('./voice.js')).leaveActiveCall();
          bus.emit('state:me');
          render();
        } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
      });
    });

    inner.querySelector('#status-save').addEventListener('click', async () => {
      const customStatusEmoji = inner.querySelector('#f-emoji').value.trim();
      const customStatusText = inner.querySelector('#f-status-text').value.trim();
      try {
        await api.setStatus({ customStatusEmoji, customStatusText });
        state.me.customStatusEmoji = customStatusEmoji;
        state.me.customStatusText = customStatusText;
        bus.emit('state:me');
        toast(t('userBar.statusUpdated'));
      } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
    });
  }

  function renderNotifications(inner) {
    const me = state.me;
    const supported = typeof Notification !== 'undefined';
    const perm = supported ? Notification.permission : 'unsupported';
    const statusLabel = {
      granted: t('userSettings.notifStatusEnabled'),
      denied: t('userSettings.notifStatusBlocked'),
      default: t('userSettings.notifStatusDefault'),
      unsupported: t('userSettings.notifStatusUnsupported'),
    }[perm];
    const sound = notifySound.get();
    inner.innerHTML = `
      <h2>${t('userSettings.notificationsTab')}</h2>
      <p style="color:var(--text-secondary);font-size:14px;margin:0 0 12px">
        ${t('userSettings.desktopNotificationsIntro')}
      </p>
      <div class="field">
        <label>${t('userSettings.desktopNotificationsLabel')}</label>
        <div style="display:flex;align-items:center;gap:12px">
          <span style="color:var(--text-muted);font-size:14px">${statusLabel}</span>
          ${perm === 'default' ? `<button class="btn btn-primary" id="notif-enable">${t('userSettings.enableButton')}</button>` : ''}
        </div>
      </div>
      <div class="divider"></div>
      <div class="field">
        <label>${t('userSettings.notificationSoundStatusLabel')}</label>
        <div id="ng-mount"></div>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="f-sound-enabled" ${sound.enabled ? 'checked' : ''}>
        <span>${t('userSettings.playSoundCheckbox')}</span>
      </label>
      ${sound.enabled ? `
      <div class="field">
        <label>${t('userSettings.soundVolumeLabel')} <span id="sound-vol-val">${Math.round(sound.volume * 100)}</span>%</label>
        <input type="range" id="f-sound-volume" min="0" max="100" value="${Math.round(sound.volume * 100)}" style="accent-color:var(--brand)">
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="f-sound-focused" ${sound.playWhenFocused ? 'checked' : ''}>
        <span>${t('userSettings.alsoPlayWhenFocusedCheckbox')}</span>
      </label>
      <div class="field">
        <label>${t('userSettings.soundSourceLabel')}</label>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="color:var(--text-secondary);font-size:14px" id="sound-source-name">${sound.useCustom && sound.customName ? escapeHtml(sound.customName) : t('userSettings.soundDefaultName')}</span>
          <button type="button" class="btn btn-secondary" id="f-sound-choose">${t('userSettings.chooseSoundButton')}</button>
          ${sound.useCustom ? `<button type="button" class="btn btn-secondary" id="f-sound-reset">${t('userSettings.resetSoundButton')}</button>` : ''}
          <input type="file" id="f-sound-file" class="hidden" accept="audio/*,.ogg,.oga,.wav,.mp3,.m4a,.mp4,.webm,.flac,.aac">
        </div>
        <div class="hint" style="margin-top:6px">${t('userSettings.soundFormatsHint')}</div>
        <div class="hint" style="margin-top:2px"><strong>${t('userSettings.soundLimitsHint', { mb: CUSTOM_MAX_BYTES / 1048576, sec: CUSTOM_MAX_SECONDS })}</strong></div>
      </div>
      <button type="button" class="btn btn-secondary" id="f-sound-test" style="margin-top:8px">${t('userSettings.testSoundButton')}</button>` : ''}`;

    inner.querySelector('#notif-enable')?.addEventListener('click', async () => {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
      renderNotifications(inner);
    });
    mountNotifyGridEditor(inner.querySelector('#ng-mount'));
    inner.querySelector('#f-sound-enabled').addEventListener('change', (e) => {
      notifySound.set({ enabled: e.target.checked });
      renderNotifications(inner);
    });
    inner.querySelector('#f-sound-volume')?.addEventListener('input', (e) => {
      inner.querySelector('#sound-vol-val').textContent = e.target.value;
      notifySound.set({ volume: Number(e.target.value) / 100 });
    });
    inner.querySelector('#f-sound-focused')?.addEventListener('change', (e) => notifySound.set({ playWhenFocused: e.target.checked }));
    inner.querySelector('#f-sound-test')?.addEventListener('click', () => notifySound.play());
    const soundFile = inner.querySelector('#f-sound-file');
    inner.querySelector('#f-sound-choose')?.addEventListener('click', () => soundFile.click());
    soundFile?.addEventListener('change', async () => {
      const file = soundFile.files[0];
      if (!file) return;
      try {
        await notifySound.setCustom(file);
        toast(t('userSettings.soundSaved'));
        notifySound.play();
      } catch (err) {
        const key = { tooLarge: 'soundErrTooLarge', tooLong: 'soundErrTooLong', storage: 'soundErrStorage' }[err.message] || 'soundErrUndecodable';
        toast(t('userSettings.' + key, { mb: CUSTOM_MAX_BYTES / 1048576, sec: CUSTOM_MAX_SECONDS }), { type: 'error' });
      }
      renderNotifications(inner);
    });
    inner.querySelector('#f-sound-reset')?.addEventListener('click', async () => {
      await notifySound.clearCustom();
      renderNotifications(inner);
    });
  }

  let stopVadMeter = null;

  async function renderVoice(inner) {
    stopVadMeter?.();
    stopVadMeter = null;
    let devices = [];
    try { devices = await navigator.mediaDevices.enumerateDevices(); } catch { /* enumerateDevices unsupported — pickers fall back to defaults */ }
    const inputs = devices.filter((d) => d.kind === 'audioinput');
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    const prefs = voicePrefs.get();
    const sbPrefs = soundboardPrefs.get();
    let capturingKey = false;

    inner.innerHTML = `
      <h2>${t('userSettings.voiceVideoTab')}</h2>
      <p style="color:var(--text-secondary);font-size:14px;margin:0 0 12px">
        ${t('userSettings.voiceVideoIntro')}
      </p>
      <div class="field">
        <label>${t('userSettings.inputDeviceLabel')}</label>
        <select class="select" id="f-input-device">
          <option value="">${t('userSettings.defaultMicrophone')}</option>
          ${inputs.map((d, i) => `<option value="${escapeHtml(d.deviceId)}" ${d.deviceId === prefs.inputDeviceId ? 'selected' : ''}>${escapeHtml(d.label || t('userSettings.microphoneFallback', { n: i + 1 }))}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>${t('userSettings.outputDeviceLabel')}</label>
        <select class="select" id="f-output-device">
          <option value="">${t('userSettings.defaultSpeaker')}</option>
          ${outputs.map((d, i) => `<option value="${escapeHtml(d.deviceId)}" ${d.deviceId === prefs.outputDeviceId ? 'selected' : ''}>${escapeHtml(d.label || t('userSettings.speakerFallback', { n: i + 1 }))}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>${t('userSettings.inputVolumeLabel')} <span id="input-vol-val">${Math.round(prefs.inputVolume * 100)}</span>%</label>
        <input type="range" id="f-input-volume" min="0" max="200" value="${Math.round(prefs.inputVolume * 100)}" style="accent-color:var(--brand)">
      </div>
      <div class="field">
        <label>${t('userSettings.outputVolumeLabel')} <span id="output-vol-val">${Math.round(prefs.outputVolume * 100)}</span>%</label>
        <input type="range" id="f-output-volume" min="0" max="200" value="${Math.round(prefs.outputVolume * 100)}" style="accent-color:var(--brand)">
      </div>
      <div class="field">
        <label class="checkbox-row"><input type="checkbox" id="f-noise-suppression" ${prefs.noiseSuppression ? 'checked' : ''}><span>${t('userSettings.noiseSuppressionLabel')}</span></label>
        <div class="hint">${t('userSettings.noiseSuppressionHint')}</div>
      </div>
      <div class="field">
        <label class="checkbox-row"><input type="checkbox" id="f-sb-mute" ${sbPrefs.muted ? 'checked' : ''}><span>${t('userSettings.soundboardMuteLabel')}</span></label>
        <label>${t('userSettings.soundboardVolumeLabel')} <span id="sb-vol-val">${Math.round(sbPrefs.volume * 100)}</span>%</label>
        <input type="range" id="f-sb-volume" min="0" max="100" value="${Math.round(sbPrefs.volume * 100)}" style="accent-color:var(--brand)">
        <div class="hint">${t('userSettings.soundboardHint')}</div>
      </div>
      <div class="field">
        <label class="checkbox-row"><input type="checkbox" id="f-music-keep" ${keepPlaying() ? 'checked' : ''}><span>${t('player.keepLabel')}</span></label>
        <div class="hint">${t('player.keepHint')}</div>
      </div>
      <div class="divider"></div>
      <div class="field">
        <label>${t('userSettings.inputModeLabel')}</label>
        <label class="checkbox-row"><input type="radio" name="f-input-mode" value="always" ${!prefs.pttEnabled && !prefs.vadEnabled ? 'checked' : ''}><span>${t('userSettings.alwaysOnOption')}</span></label>
        <label class="checkbox-row"><input type="radio" name="f-input-mode" value="vad" ${prefs.vadEnabled ? 'checked' : ''}><span>${t('userSettings.voiceActivityOption')}</span></label>
        <label class="checkbox-row"><input type="radio" name="f-input-mode" value="ptt" ${prefs.pttEnabled ? 'checked' : ''}><span>${t('userSettings.pushToTalkOption')}</span></label>
      </div>
      ${prefs.vadEnabled || (prefs.pttEnabled && prefs.pttVadAlt) ? `
      <div class="field">
        <label>${t('userSettings.sensitivityLabelPrefix')}<span id="vad-threshold-val">${prefs.vadThreshold}</span>${t('userSettings.sensitivityLabelSuffix')}</label>
        <div class="vad-meter"><div class="vad-track"></div><div class="vad-fill" id="vad-fill"></div>
          <input type="range" id="f-vad-threshold" min="1" max="80" value="${prefs.vadThreshold}"></div>
        <div class="hint" id="vad-meter-hint">${t('userSettings.micLevelHint')}</div>
      </div>` : ''}
      ${prefs.pttEnabled ? `
      <div class="field">
        <label>${t('userSettings.pushToTalkKeyLabel')}</label>
        <button type="button" class="btn btn-secondary" id="f-ptt-key" style="width:160px">${keyLabel(prefs.pttKey)}</button>
      </div>
      <div class="field">
        <label>${t('userSettings.pttReleaseDelayLabel')}</label>
        <input type="number" class="input" id="f-ptt-delay" min="0" max="${PTT_DELAY_MAX_MS}" step="50" value="${prefs.pttReleaseDelayMs}" style="width:120px">
        <div class="hint">${t('userSettings.pttReleaseDelayHint')}</div>
      </div>
      <div class="field">
        <label class="checkbox-row"><input type="checkbox" id="f-ptt-vad" ${prefs.pttVadAlt ? 'checked' : ''}><span>${t('userSettings.pttVadAltLabel')}</span></label>
        <div class="hint">${t('userSettings.pttVadAltHint')}</div>
      </div>` : ''}
      <div class="divider"></div>
      <div class="field">
        <label class="checkbox-row"><input type="checkbox" id="f-echo-reduction" ${prefs.echoReduction ? 'checked' : ''}><span>${t('userSettings.echoReductionLabel')}</span></label>
        ${prefs.echoReduction ? `<label>${t('userSettings.echoReductionDbLabel')}</label>
        <input type="number" class="input" id="f-echo-db" min="${ECHO_DB_MIN}" max="${ECHO_DB_MAX}" step="1" value="${prefs.echoReductionDb}" style="width:120px">` : ''}
        <div class="hint">${t('userSettings.echoReductionHint')}</div>
        <label class="checkbox-row"><input type="checkbox" id="f-spatial" ${prefs.spatialAudio ? 'checked' : ''}><span>${t('userSettings.spatialAudioLabel')}</span></label>
        <div class="hint">${t('userSettings.spatialAudioHint')}</div>
      </div>`;

    inner.querySelector('#f-input-device').addEventListener('change', (e) => {
      voicePrefs.set({ inputDeviceId: e.target.value || null });
      renderVoice(inner);
    });
    const vadFill = inner.querySelector('#vad-fill');
    if (vadFill) {
      const slider = inner.querySelector('#f-vad-threshold');
      let cancelled = false;
      let stop = null;
      stopVadMeter = () => { cancelled = true; stop?.(); };
      startMicMeter(prefs.inputDeviceId, (level) => {
        if (!vadFill.isConnected) { stopVadMeter(); return; }
        vadFill.style.width = `${Math.min(100, (level / Number(slider.max)) * 100)}%`;
        vadFill.classList.toggle('open', level > Number(slider.value));
      }).then((s) => { if (cancelled) s(); else stop = s; })
        .catch(() => { inner.querySelector('#vad-meter-hint').textContent = t('userSettings.micLevelUnavailable'); });
    }
    inner.querySelector('#f-noise-suppression').addEventListener('change', (e) => voicePrefs.set({ noiseSuppression: e.target.checked }));
    inner.querySelector('#f-output-device').addEventListener('change', (e) => voicePrefs.set({ outputDeviceId: e.target.value || null }));
    inner.querySelector('#f-input-volume').addEventListener('input', (e) => {
      inner.querySelector('#input-vol-val').textContent = e.target.value;
      voicePrefs.set({ inputVolume: Number(e.target.value) / 100 });
    });
    inner.querySelector('#f-output-volume').addEventListener('input', (e) => {
      inner.querySelector('#output-vol-val').textContent = e.target.value;
      voicePrefs.set({ outputVolume: Number(e.target.value) / 100 });
    });
    inner.querySelector('#f-music-keep').addEventListener('change', (e) => setKeepPlaying(e.target.checked));
    inner.querySelector('#f-sb-mute').addEventListener('change', (e) => soundboardPrefs.set({ muted: e.target.checked }));
    inner.querySelector('#f-sb-volume').addEventListener('input', (e) => {
      inner.querySelector('#sb-vol-val').textContent = e.target.value;
      soundboardPrefs.set({ volume: Number(e.target.value) / 100 });
    });
    inner.querySelectorAll('input[name="f-input-mode"]').forEach((r) => r.addEventListener('change', (e) => {
      voicePrefs.set({ vadEnabled: e.target.value === 'vad', pttEnabled: e.target.value === 'ptt' });
      renderVoice(inner);
    }));
    inner.querySelector('#f-vad-threshold')?.addEventListener('input', (e) => {
      inner.querySelector('#vad-threshold-val').textContent = e.target.value;
      voicePrefs.set({ vadThreshold: Number(e.target.value) });
    });

    inner.querySelector('#f-ptt-delay')?.addEventListener('change', (e) => {
      const v = Math.max(0, Math.min(PTT_DELAY_MAX_MS, Math.round(Number(e.target.value)) || 0));
      e.target.value = v;
      voicePrefs.set({ pttReleaseDelayMs: v });
    });
    inner.querySelector('#f-ptt-vad')?.addEventListener('change', (e) => {
      voicePrefs.set({ pttVadAlt: e.target.checked });
      renderVoice(inner);
    });
    inner.querySelector('#f-echo-reduction').addEventListener('change', (e) => {
      voicePrefs.set({ echoReduction: e.target.checked });
      renderVoice(inner);
    });
    inner.querySelector('#f-spatial').addEventListener('change', (e) => {
      voicePrefs.set({ spatialAudio: e.target.checked });
    });
    inner.querySelector('#f-echo-db')?.addEventListener('change', (e) => {
      const n = Math.round(Number(e.target.value));
      const v = e.target.value.trim() === '' || !Number.isFinite(n) ? 10 : Math.max(ECHO_DB_MIN, Math.min(ECHO_DB_MAX, n));
      e.target.value = v;
      voicePrefs.set({ echoReductionDb: v });
    });

    const keyBtn = inner.querySelector('#f-ptt-key');
    keyBtn?.addEventListener('click', () => {
      if (capturingKey) return;
      capturingKey = true;
      keyBtn.textContent = t('userSettings.pressAnyKey');
      const onKey = (e) => {
        e.preventDefault();
        voicePrefs.set({ pttKey: e.code });
        keyBtn.textContent = keyLabel(e.code);
        capturingKey = false;
        document.removeEventListener('keydown', onKey, true);
      };
      document.addEventListener('keydown', onKey, true);
    });
  }

  // Mirrors electron/trayIcon.js's built-in BRAND/STATUS_COLORS - shown as each color input's
  // value whenever the user hasn't overridden that one, so the swatch always reflects what the
  // actual tray icon looks like right now, not just an empty/unset-looking input.
  const TRAY_DEFAULTS = { base: '#0d9488', online: '#23a55a', idle: '#f0b232', dnd: '#f23f43', offline: '#80848e' };

  async function renderApp(inner) {
    inner.innerHTML = `<h2>${t('userSettings.desktopAppTab')}</h2><div class="panel-loading" style="height:80px"><div class="spinner"></div></div>`;
    const settings = await window.dismeshClient.getAppSettings();
    const dc0 = window.dismeshClient;
    const badgeColors = settings.trayBadgeColors || {};
    const badgeLabels = { online: t('common.statusOnline'), idle: t('common.statusIdle'), dnd: t('common.statusDnd'), offline: t('userSettings.trayStatusOffline') };
    inner.innerHTML = `
      <h2>${t('userSettings.desktopAppTab')}</h2>
      <label class="checkbox-row">
        <input type="checkbox" id="f-close-tray" ${settings.closeToTray ? 'checked' : ''}>
        <span>${t('userSettings.closeToTrayCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-start-minimized" ${settings.startMinimized ? 'checked' : ''}>
        <span>${t('userSettings.startMinimizedCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-start-windows" ${settings.startWithWindows ? 'checked' : ''}>
        <span>${t('userSettings.startWithWindowsCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-invite-links" ${settings.handleInviteLinks ? 'checked' : ''}>
        <span>${t('userSettings.handleInviteLinksCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-f11" ${settings.f11Fullscreen !== false ? 'checked' : ''}>
        <span>${t('userSettings.f11FullscreenCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-notify-hidden" ${settings.notifyWhenHidden !== false ? 'checked' : ''}>
        <span>${t('userSettings.notifyWhenHiddenCheckbox')}</span>
      </label>
      <label class="checkbox-row">
        <input type="checkbox" id="f-notify-unfocused" ${settings.notifyWhenUnfocused ? 'checked' : ''}>
        <span>${t('userSettings.notifyWhenUnfocusedCheckbox')}</span>
      </label>
      ${dc0.restartApp ? `<label class="checkbox-row">
        <input type="checkbox" id="f-no-gpu" ${settings.disableHardwareAcceleration ? 'checked' : ''}>
        <span>${t('userSettings.disableGpuCheckbox')}</span>
      </label>
      <div class="hint" id="f-no-gpu-note" style="display:none;margin:-6px 0 8px 28px">${t('userSettings.disableGpuRestartHint')} <button class="btn btn-secondary btn-sm" id="f-no-gpu-restart">${t('userSettings.restartNowButton')}</button></div>` : ''}
      <div class="field" style="margin-top:8px">
        <label>${t('userSettings.trayRecentCountLabel')}</label>
        <input type="number" class="input" id="f-tray-recent" min="0" max="15" step="1" value="${settings.trayRecentCount ?? 5}" style="max-width:120px">
        <div class="hint">${t('userSettings.trayRecentCountHint')}</div>
      </div>
      <div class="hint" style="margin-top:8px">${t('userSettings.trayRightClickHint')}</div>
      <div class="field" style="margin-top:16px">
        <button class="btn btn-secondary" id="f-clear-cache">${t('userSettings.clearCacheButton')}</button>
        <div class="hint">${t('userSettings.clearCacheHint')}</div>
      </div>
      <div id="updates-section" style="margin-top:16px"></div>
      <div class="divider"></div>
      <h2>${t('userSettings.trayIconHeading')}</h2>
      <p class="hint" style="margin:-8px 0 16px">${t('userSettings.trayIconHint')}</p>
      <div class="field">
        <label>${t('userSettings.baseIconColorLabel')}</label>
        <div style="display:flex;align-items:center;gap:8px">
          <input type="color" class="theme-color-input" id="f-tray-base" value="${settings.trayIconColor || TRAY_DEFAULTS.base}">
          <button class="btn btn-ghost btn-sm" id="f-tray-base-reset">${t('userSettings.resetButton')}</button>
        </div>
      </div>
      <div class="field">
        <label>${t('userSettings.unreadBadgeColorsLabel')}</label>
        <div style="display:flex;flex-wrap:wrap;gap:16px">
          ${['online', 'idle', 'dnd', 'offline'].map((s) => `
            <div style="display:flex;align-items:center;gap:6px">
              <input type="color" class="theme-color-input" data-badge="${s}" value="${badgeColors[s] || TRAY_DEFAULTS[s]}">
              <span style="font-size:13px">${escapeHtml(badgeLabels[s])}</span>
            </div>`).join('')}
        </div>
        <button class="btn btn-ghost btn-sm" id="f-tray-badges-reset" style="margin-top:8px">${t('userSettings.resetAllButton')}</button>
      </div>
      <div class="field">
        <label>${t('userSettings.trayNumberColorLabel')}</label>
        <div style="display:flex;align-items:center;gap:8px">
          <input type="color" class="theme-color-input" id="f-tray-number" value="${settings.trayNumberColor || '#ffffff'}">
          <button class="btn btn-ghost btn-sm" id="f-tray-number-reset">${t('userSettings.resetButton')}</button>
        </div>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="f-tray-pulse" ${settings.trayPulse !== false ? 'checked' : ''}>
        <span>${t('userSettings.trayPulseCheckbox')}</span>
      </label>`;

    const dc = window.dismeshClient;
    if (dc.getUpdates) {
      renderUpdatesSection(inner.querySelector('#updates-section'), { get: dc.getUpdates, set: dc.setUpdates, check: dc.checkUpdates, apply: dc.applyUpdate }, t, escapeHtml).catch(() => {});
    }
    inner.querySelector('#f-clear-cache').addEventListener('click', async (e) => {
      e.target.disabled = true;
      const res = await window.dismeshClient.clearCache();
      e.target.disabled = false;
      if (!res || !res.ok) { toast(t('userSettings.clearCacheFailedToast')); return; }
      toast(res.freedBytes ? t('userSettings.clearCacheDoneSizeToast', { size: (res.freedBytes / 1048576).toFixed(1) }) : t('userSettings.clearCacheDoneToast'));
    });
    inner.querySelector('#f-close-tray').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ closeToTray: e.target.checked });
      toast(e.target.checked ? t('userSettings.minimizeToTrayToast') : t('userSettings.quitOnCloseToast'));
    });
    inner.querySelector('#f-no-gpu')?.addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ disableHardwareAcceleration: e.target.checked });
      inner.querySelector('#f-no-gpu-note').style.display = '';
    });
    inner.querySelector('#f-no-gpu-restart')?.addEventListener('click', () => window.dismeshClient.restartApp());
    inner.querySelector('#f-start-minimized').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ startMinimized: e.target.checked });
    });
    inner.querySelector('#f-notify-hidden').addEventListener('change', (e) => window.dismeshClient.setAppSettings({ notifyWhenHidden: e.target.checked }));
    inner.querySelector('#f-notify-unfocused').addEventListener('change', (e) => window.dismeshClient.setAppSettings({ notifyWhenUnfocused: e.target.checked }));
    inner.querySelector('#f-tray-recent').addEventListener('change', async (e) => {
      const n = Math.max(0, Math.min(15, Math.round(Number(e.target.value)) || 0));
      e.target.value = n;
      await window.dismeshClient.setAppSettings({ trayRecentCount: n });
    });
    inner.querySelector('#f-f11').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ f11Fullscreen: e.target.checked });
    });
    inner.querySelector('#f-start-windows').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ startWithWindows: e.target.checked });
      toast(e.target.checked ? t('userSettings.startsWithWindowsToast') : t('userSettings.noLongerStartsWithWindowsToast'));
    });
    inner.querySelector('#f-invite-links').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ handleInviteLinks: e.target.checked });
      toast(e.target.checked ? t('userSettings.inviteLinksOnToast') : t('userSettings.inviteLinksOffToast'));
    });
    inner.querySelector('#f-tray-base').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ trayIconColor: e.target.value });
      toast(t('userSettings.trayColorUpdatedToast'));
    });
    inner.querySelector('#f-tray-base-reset').addEventListener('click', async () => {
      await window.dismeshClient.setAppSettings({ trayIconColor: null });
      renderApp(inner);
    });
    inner.querySelectorAll('[data-badge]').forEach((input) => {
      input.addEventListener('change', async (e) => {
        await window.dismeshClient.setAppSettings({ trayBadgeColors: { [e.target.dataset.badge]: e.target.value } });
        toast(t('userSettings.trayBadgeUpdatedToast'));
      });
    });
    inner.querySelector('#f-tray-number').addEventListener('change', async (e) => {
      await window.dismeshClient.setAppSettings({ trayNumberColor: e.target.value });
      toast(t('userSettings.trayBadgeUpdatedToast'));
    });
    inner.querySelector('#f-tray-number-reset').addEventListener('click', async () => {
      await window.dismeshClient.setAppSettings({ trayNumberColor: null });
      renderApp(inner);
    });
    inner.querySelector('#f-tray-pulse').addEventListener('change', (e) => window.dismeshClient.setAppSettings({ trayPulse: e.target.checked }));
    inner.querySelector('#f-tray-badges-reset').addEventListener('click', async () => {
      await window.dismeshClient.setAppSettings({ trayBadgeColors: { online: null, idle: null, dnd: null, offline: null } });
      renderApp(inner);
    });
  }

  async function renderDownloads(inner) {
    inner.innerHTML = `<h2>${t('userSettings.downloadsHeading')}</h2><div class="panel-loading" style="height:80px"><div class="spinner"></div></div>`;
    const settings = await window.dismeshClient.getAppSettings();
    const folderMode = settings.downloadMode === 'folder';
    inner.innerHTML = `
      <h2>${t('userSettings.downloadsHeading')}</h2>
      <label class="checkbox-row"><input type="radio" name="f-dl-mode" value="ask" ${folderMode ? '' : 'checked'}><span>${t('userSettings.downloadsAskRadio')}</span></label>
      <label class="checkbox-row"><input type="radio" name="f-dl-mode" value="folder" ${folderMode ? 'checked' : ''}><span>${t('userSettings.downloadsFolderRadio')}</span></label>
      <div class="field" style="margin-top:16px">
        <label>${t('userSettings.downloadsFolderLabel')}</label>
        <div style="display:flex;gap:8px">
          <input type="text" id="f-dl-dir" style="flex:1" value="${escapeHtml(settings.downloadDir)}" placeholder="${escapeHtml(t('userSettings.downloadsFolderPlaceholder'))}" spellcheck="false">
          <button class="btn btn-ghost" id="f-dl-browse">${t('userSettings.downloadsBrowse')}</button>
        </div>
        <div class="hint" style="margin-top:6px">${escapeHtml(t('userSettings.downloadsDefaultHint', { dir: settings.defaultDownloadDir }))}</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost" id="f-dl-open">${t('userSettings.downloadsOpenFolder')}</button>
      </div>`;
    const dirInput = inner.querySelector('#f-dl-dir');
    const setDl = async (patch) => {
      const r = await window.dismeshClient.setAppSettings(patch);
      if (r && r.ok === false) throw new Error(t('userSettings.downloadsInvalidPathToast'));
    };
    autosave([...inner.querySelectorAll('input[name="f-dl-mode"]')], (v) => setDl({ downloadMode: v }));
    const dirSave = autosave(dirInput, (v) => setDl({ downloadDir: v }));
    inner.querySelector('#f-dl-browse').addEventListener('click', async () => {
      const dir = await window.dismeshClient.selectDownloadDir();
      if (!dir) return;
      dirInput.value = dir;
      dirSave.flush();
    });
    inner.querySelector('#f-dl-open').addEventListener('click', () => window.dismeshClient.openDownloadDir());
  }

  // Per-user CSS-variable theme: colors + font only, no free-form CSS (see server/lib/theme.js
  // sanitizeTheme for why) — this is the picker UI plus the export/import "share it as text" box.
  async function renderAppearance(inner) {
    const me = state.me;
    let pending;
    try { pending = (await api.getTheme()).theme; } catch { pending = { ...DEFAULT_THEME }; }
    let languageOptions = [];
    let currentLanguageCode = me.language || 'en';
    try { languageOptions = (await api.getLanguages()).languages; } catch { /* leave empty; select just won't render usefully */ }
    let landingView = 'home';
    try { landingView = (await api.getUiPrefs()).uiPrefs.landingView || 'home'; } catch { /* leave default */ }
    const unreadPrefs = unreadPrefsOf(state.uiPrefs);
    let friendsTabDefault = state.uiPrefs?.friendsTabDefault || 'lastVisited';
    let nameColorSource = state.uiPrefs?.nameColorSource || 'own';

    function paint() {
      inner.innerHTML = `
        <h2>${t('userSettings.appearanceTab')}</h2>
        <p class="hint" style="color:var(--text-secondary);font-size:14px;margin:0 0 12px">
          ${t('userSettings.appearanceHint')}
        </p>
        <div class="field">
          <label>${t('userSettings.languageLabel')}</label>
          <select class="input" id="f-language" style="max-width:280px">
            ${languageOptions.map((l) => `<option value="${escapeHtml(l.code)}" ${l.code === currentLanguageCode ? 'selected' : ''}>${escapeHtml(l.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.landingViewLabel')}</label>
          <select class="input" id="f-landing-view" style="max-width:280px">
            <option value="home" ${landingView === 'home' ? 'selected' : ''}>${t('userSettings.landingViewHome')}</option>
            <option value="lastLocation" ${landingView === 'lastLocation' ? 'selected' : ''}>${t('userSettings.landingViewLastLocation')}</option>
            <option value="servers" ${landingView === 'servers' ? 'selected' : ''}>${t('userSettings.landingViewServers')}</option>
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.friendsTabLabel')}</label>
          <select class="input" id="f-friends-tab" style="max-width:280px">
            <option value="lastVisited" ${friendsTabDefault === 'lastVisited' ? 'selected' : ''}>${t('userSettings.friendsTabLast')}</option>
            ${['online', 'all', 'pending', 'blocked'].map((id) => `<option value="${id}" ${friendsTabDefault === id ? 'selected' : ''}>${t('friends.tab' + id[0].toUpperCase() + id.slice(1))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.unreadLineLabel')}</label>
          <select class="input" id="f-unread-line" style="max-width:280px">
            <option value="on" ${unreadPrefs.unreadLine === 'on' ? 'selected' : ''}>${t('userSettings.unreadLineOn')}</option>
            <option value="off" ${unreadPrefs.unreadLine === 'off' ? 'selected' : ''}>${t('userSettings.unreadLineOff')}</option>
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.unreadAlwaysLabel')}</label>
          <select class="input" id="f-unread-always" style="max-width:280px">
            <option value="off" ${unreadPrefs.unreadAlways === 'off' ? 'selected' : ''}>${t('userSettings.unreadAlwaysOff')}</option>
            <option value="on" ${unreadPrefs.unreadAlways === 'on' ? 'selected' : ''}>${t('userSettings.unreadAlwaysOn')}</option>
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.unreadJumpLabel')}</label>
          <select class="input" id="f-unread-jump" style="max-width:280px">
            <option value="firstUnread" ${unreadPrefs.unreadJump === 'firstUnread' ? 'selected' : ''}>${t('userSettings.unreadJumpFirst')}</option>
            <option value="bottom" ${unreadPrefs.unreadJump === 'bottom' ? 'selected' : ''}>${t('userSettings.unreadJumpBottom')}</option>
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.unreadContextLabel')}</label>
          <input type="number" class="input" id="f-unread-context" min="0" max="50" value="${unreadPrefs.unreadContext}" style="max-width:120px">
        </div>
        <div class="field">
          <label>${t('userSettings.initialMessagesLabel')}</label>
          <input type="number" class="input" id="f-initial-messages" min="20" max="100" value="${unreadPrefs.initialMessages}" style="max-width:120px">
        </div>
        <div class="divider"></div>
        <div class="field">
          <label>${t('userSettings.nameColorSourceLabel')}</label>
          <select class="input" id="f-name-color-source" style="max-width:280px">
            <option value="own" ${nameColorSource === 'own' ? 'selected' : ''}>${t('userSettings.nameColorSourceOwn')}</option>
            <option value="server" ${nameColorSource === 'server' ? 'selected' : ''}>${t('userSettings.nameColorSourceServer')}</option>
          </select>
          <div class="hint">${t('userSettings.nameColorSourceHint')}</div>
        </div>
        <div class="divider"></div>
        <div class="field">
          <label>${t('userSettings.presetsLabel')}</label>
          <button type="button" class="btn btn-secondary" id="f-theme-editor" style="align-self:flex-start;margin-bottom:8px">${t('userSettings.themeEditorOpen')}</button>
          <div class="theme-preset-grid">
            ${PRESETS.map((p) => `
              <button type="button" class="theme-preset-btn" data-preset="${escapeHtml(p.name)}">
                <span class="theme-preset-swatch" style="background:${p.theme.gradFrom ? `linear-gradient(135deg, ${p.theme.gradFrom}, ${p.theme.gradTo})` : (p.theme.brand || '#0d9488')};border:2px solid ${p.theme.brand || '#0d9488'}"></span>${escapeHtml(p.name)}
              </button>`).join('')}
          </div>
        </div>
        <div class="divider"></div>
        ${COLOR_FIELDS.map((f) => `
          <div class="field theme-color-row">
            <label title="${escapeHtml(t('userSettings.color' + f.key[0].toUpperCase() + f.key.slice(1) + 'Tip'))}">${escapeHtml(t('userSettings.color' + f.key[0].toUpperCase() + f.key.slice(1)))}</label>
            <div style="display:flex;align-items:center;gap:8px">
              <input type="color" class="theme-color-input" id="f-color-${f.key}" value="${pending[f.key] || f.default}">
              <button type="button" class="btn-icon" data-clear="${f.key}" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
            </div>
          </div>`).join('')}
        <div class="divider"></div>
        <div class="field"><label>${t('userSettings.gradientHeading')}</label><div style="color:var(--text-muted);font-size:13px">${t('userSettings.gradientHint')}</div></div>
        ${GRADIENT_FIELDS.map((f) => `
          <div class="field theme-color-row">
            <label>${t(f.key === 'gradFrom' ? 'userSettings.gradientStartLabel' : 'userSettings.gradientEndLabel')}</label>
            <div style="display:flex;align-items:center;gap:8px">
              <input type="color" class="theme-color-input" id="f-color-${f.key}" value="${pending[f.key] || f.default}">
              <button type="button" class="btn-icon" data-clear="${f.key}" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
            </div>
          </div>`).join('')}
        <div class="field theme-color-row">
          <label>${t('userSettings.gradientAngleLabel')}</label>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="range" min="0" max="360" step="5" id="f-grad-angle" value="${Number.isInteger(pending.gradAngle) ? pending.gradAngle : 135}">
            <span id="f-grad-angle-val">${Number.isInteger(pending.gradAngle) ? pending.gradAngle : 135}°</span>
          </div>
        </div>
        <div class="divider"></div>
        <div class="field"><label>${t('userSettings.sidebarGradientHeading')}</label><div style="color:var(--text-muted);font-size:13px">${t('userSettings.sidebarGradientHint')}</div></div>
        ${SIDEBAR_GRADIENT_FIELDS.map((f) => `
          <div class="field theme-color-row">
            <label>${t(f.key === 'sbFrom' ? 'userSettings.sidebarGradientStartLabel' : 'userSettings.sidebarGradientEndLabel')}</label>
            <div style="display:flex;align-items:center;gap:8px">
              <input type="color" class="theme-color-input" id="f-color-${f.key}" value="${pending[f.key] || f.default}">
              <button type="button" class="btn-icon" data-clear="${f.key}" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
            </div>
          </div>`).join('')}
        <div class="field theme-color-row">
          <label>${t('userSettings.sidebarGradientAngleLabel')}</label>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="range" min="0" max="360" step="5" id="f-sb-angle" value="${Number.isInteger(pending.sbAngle) ? pending.sbAngle : 180}">
            <span id="f-sb-angle-val">${Number.isInteger(pending.sbAngle) ? pending.sbAngle : 180}°</span>
          </div>
        </div>
        <div class="divider"></div>
        <div class="field">
          <label>${t('userSettings.fontLabel')}</label>
          <select class="select" id="f-font">
            ${Object.entries(FONT_LABELS).map(([k, label]) => `<option value="${k}" ${pending.font === k ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>${t('userSettings.chatFontLabel')}</label>
          <div class="hint">${t('userSettings.chatFontHint')}</div>
          <select class="select" id="f-chat-font">
            ${Object.entries(CHAT_FONT_LABELS).map(([k, label]) => `<option value="${k}" ${(pending.chatFont || 'default') === k ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
          </select>
        </div>
        <div class="field theme-color-row">
          <label>${t('userSettings.chatSizeLabel')}</label>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="range" min="${CHAT_SIZE_MIN}" max="${CHAT_SIZE_MAX}" step="1" id="f-chat-size" value="${pending.chatSize || 15}">
            <span id="f-chat-size-val">${pending.chatSize ? `${pending.chatSize}px` : t('userSettings.chatSizeDefault')}</span>
            <button type="button" class="btn-icon" id="f-chat-size-clear" title="${t('userSettings.resetToDefaultTitle')}">${icons.x(14)}</button>
          </div>
        </div>
        <div class="divider"></div>
        <div class="field">
          <label>${t('userSettings.exportLabel')}</label>
          <div class="hint">${t('userSettings.exportHelp')}</div>
          <textarea class="textarea" id="f-export" readonly rows="5">${escapeHtml(generateCss(pending) || t('userSettings.defaultThemeComment'))}</textarea>
          <button type="button" class="btn btn-secondary" id="f-copy" style="align-self:flex-start">${t('userSettings.copyCssButton')}</button>
        </div>
        <div class="field">
          <label>${t('userSettings.importLabel')}</label>
          <div class="hint">${t('userSettings.importHelp')}</div>
          <textarea class="textarea" id="f-import" rows="5" placeholder=":root { --brand: #0d9488; }"></textarea>
          <button type="button" class="btn btn-secondary" id="f-import-btn" style="align-self:flex-start">${t('userSettings.applyPastedCssButton')}</button>
        </div>
        <div class="divider"></div>
        <button type="button" class="btn btn-danger" id="f-reset">${t('userSettings.resetToDefaultButton')}</button>`;

      for (const f of COLOR_FIELDS) {
        const colorInput = inner.querySelector(`#f-color-${f.key}`);
        colorInput.addEventListener('input', () => { pending[f.key] = colorInput.value; preview(); });
        colorInput.addEventListener('change', () => save());
        inner.querySelector(`[data-clear="${f.key}"]`).addEventListener('click', () => { pending[f.key] = ''; save(); paint(); });
      }
      for (const f of [...GRADIENT_FIELDS, ...SIDEBAR_GRADIENT_FIELDS]) {
        const colorInput = inner.querySelector(`#f-color-${f.key}`);
        colorInput.addEventListener('input', () => { pending[f.key] = colorInput.value; preview(); });
        colorInput.addEventListener('change', () => save());
        inner.querySelector(`[data-clear="${f.key}"]`).addEventListener('click', () => { pending[f.key] = ''; save(); paint(); });
      }
      const angleInput = inner.querySelector('#f-grad-angle');
      angleInput.addEventListener('input', () => {
        pending.gradAngle = Number(angleInput.value);
        inner.querySelector('#f-grad-angle-val').textContent = `${angleInput.value}°`;
        preview();
      });
      angleInput.addEventListener('change', () => save());
      const sbAngleInput = inner.querySelector('#f-sb-angle');
      sbAngleInput.addEventListener('input', () => {
        pending.sbAngle = Number(sbAngleInput.value);
        inner.querySelector('#f-sb-angle-val').textContent = `${sbAngleInput.value}°`;
        preview();
      });
      sbAngleInput.addEventListener('change', () => save());
      inner.querySelector('#f-font').addEventListener('change', (e) => { pending.font = e.target.value; save(); });
      inner.querySelector('#f-chat-font').addEventListener('change', (e) => { pending.chatFont = e.target.value; save(); });
      const chatSizeInput = inner.querySelector('#f-chat-size');
      chatSizeInput.addEventListener('input', () => {
        pending.chatSize = Number(chatSizeInput.value);
        inner.querySelector('#f-chat-size-val').textContent = `${chatSizeInput.value}px`;
        preview();
      });
      chatSizeInput.addEventListener('change', () => save());
      inner.querySelector('#f-chat-size-clear').addEventListener('click', () => { pending.chatSize = 0; save(); paint(); });
      inner.querySelector('#f-language')?.addEventListener('change', async (e) => {
        const code = e.target.value;
        try {
          await api.setMyLanguage(code);
          currentLanguageCode = code;
          toast(t('userSettings.languageReloadToast'), {
            action: { label: t('userSettings.languageReloadButton'), onClick: () => window.location.reload() },
          });
        } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
      });
      inner.querySelector('#f-landing-view')?.addEventListener('change', async (e) => {
        const value = e.target.value;
        const prev = landingView;
        landingView = value;
        try {
          await api.setUiPrefs({ landingView: value });
          if (state.uiPrefs) state.uiPrefs.landingView = value;
          bus.emit('ui:landingView', value);
        }
        catch (err) { landingView = prev; e.target.value = prev; toast(apiErrorMessage(err), { type: 'error' }); }
      });
      inner.querySelector('#f-friends-tab')?.addEventListener('change', async (e) => {
        const value = e.target.value;
        const prev = friendsTabDefault;
        friendsTabDefault = value;
        try { Object.assign(state.uiPrefs, (await api.setUiPrefs({ friendsTabDefault: value })).uiPrefs); }
        catch (err) { friendsTabDefault = prev; e.target.value = prev; toast(apiErrorMessage(err), { type: 'error' }); }
      });
      for (const [id, key] of [['#f-name-color-source', 'nameColorSource']]) {
        inner.querySelector(id)?.addEventListener('change', async (e) => {
          const prev = state.uiPrefs?.[key] || 'own';
          try {
            const res = await api.setUiPrefs({ [key]: e.target.value });
            Object.assign(state.uiPrefs, res.uiPrefs);
            nameColorSource = state.uiPrefs.nameColorSource || 'own'; bus.emit('ws:shared_assets_changed');
          } catch (err) { e.target.value = prev; toast(apiErrorMessage(err), { type: 'error' }); }
        });
      }
      for (const [id, key, num] of [['#f-unread-line', 'unreadLine'], ['#f-unread-always', 'unreadAlways'], ['#f-unread-jump', 'unreadJump'], ['#f-unread-context', 'unreadContext', true], ['#f-initial-messages', 'initialMessages', true]]) {
        inner.querySelector(id)?.addEventListener('change', async (e) => {
          const value = num ? Number(e.target.value) : e.target.value;
          const prev = unreadPrefs[key];
          try {
            const res = await api.setUiPrefs({ [key]: value });
            Object.assign(state.uiPrefs, res.uiPrefs);
            unreadPrefs[key] = unreadPrefsOf(res.uiPrefs)[key];
            e.target.value = unreadPrefs[key];
          } catch (err) { e.target.value = prev; toast(apiErrorMessage(err), { type: 'error' }); }
        });
      }
      inner.querySelectorAll('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
        pending = { ...PRESETS.find((p) => p.name === btn.dataset.preset).theme, chatFont: pending.chatFont, chatSize: pending.chatSize };
        save(); paint();
      }));
      inner.querySelector('#f-theme-editor').addEventListener('click', () => openThemeEditor({
        theme: pending,
        onSave: async (next) => { pending = { ...next, chatFont: pending.chatFont, chatSize: pending.chatSize }; await save(); paint(); },
      }));
      inner.querySelector('#f-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(generateCss(pending)); toast(t('userSettings.themeCssCopiedToast')); }
        catch { toast(t('userSettings.couldNotCopyCss'), { type: 'error' }); }
      });
      inner.querySelector('#f-import-btn').addEventListener('click', () => {
        const text = inner.querySelector('#f-import').value;
        if (!text.trim()) return;
        pending = parseCss(text);
        save(); paint();
        toast(t('userSettings.themeImportedToast'));
      });
      inner.querySelector('#f-reset').addEventListener('click', () => { pending = { ...DEFAULT_THEME }; save(); paint(); });
    }

    // Live-updates the actual app immediately (not just this panel) so a color drag previews for
    // real — but doesn't hit the network on every drag tick, only on the picker's 'change'.
    function preview() { applyTheme(pending); }
    async function save() {
      preview();
      try { await api.setTheme(pending); }
      catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
    }

    paint();
  }

  const nextPaint = () => new Promise((r) => setTimeout(r, 0));

  async function showWorking(btn) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = t('auth.working');
    await nextPaint();
    return () => { btn.disabled = false; btn.textContent = label; };
  }

  // Sets the password (to the same value when restoring) and re-wraps the seed backup in one request.
  async function changePasswordWithBackup(me, seed, currentPassword, newPassword) {
    if (me.authMode === 'split') {
      const current = await currentCredential(me, currentPassword);
      const next = await splitCredential(newPassword);
      await api.changePassword({
        currentAuthKey: current.authKey, newAuthKey: next.authKey, newAuthSalt: next.authSalt, backup: await wrapFor(seed, next),
      });
    } else {
      await api.changePassword({ currentPassword, newPassword, backup: await wrapFor(seed, legacyCredential(newPassword)) });
    }
  }

  // Same, for a user with no seed to re-wrap at all: the server-side backup is explicitly dropped
  // instead, leaving the account in the same no-seed-on-device state (no usable backup either way).
  async function changePasswordDroppingBackup(me, currentPassword, newPassword) {
    if (me.authMode === 'split') {
      const current = await currentCredential(me, currentPassword);
      const next = await splitCredential(newPassword);
      await api.changePassword({
        currentAuthKey: current.authKey, newAuthKey: next.authKey, newAuthSalt: next.authSalt, dropBackup: true,
      });
    } else {
      await api.changePassword({ currentPassword, newPassword, dropBackup: true });
    }
  }

  function confirmPasswordChange(me, dropsBackup) {
    const exported = lastExportedAt(me.id);
    const body = (key) => `${t(key)}${!dropsBackup && !exported ? `<br><br><b>${t('passport.changeConfirmNoExport')}</b>` : ''}`;
    return new Promise((resolve) => {
      confirmModal({
        title: t('passport.changeConfirm1Title'),
        message: body(dropsBackup ? 'passport.changeConfirm1Drop' : 'passport.changeConfirm1'),
        confirmLabel: t('passport.changeConfirm1Button'),
        onConfirm: () => {
          confirmModal({
            title: t('passport.changeConfirm2Title'),
            message: t('passport.changeConfirm2'),
            confirmLabel: t('passport.changeConfirm2Button'),
            onConfirm: () => resolve(true),
          });
        },
      });
    });
  }

  async function renderPassport(inner) {
    const me = state.me;
    const seedBytes = me.passportId ? await getVerifiedSeed(me) : null;
    const exportedAt = lastExportedAt(me.id);
    const idBlock = `
      <div class="field">
        <label>${t('passport.idLabel')}</label>
        <div style="display:flex;gap:8px;align-items:center">
          <code class="passport-id" title="${escapeHtml(me.passportId || '')}">${me.passportId ? escapeHtml(formatPassportId(me.passportId)) : '-'}</code>
          <button type="button" class="btn btn-secondary" id="pp-copy">${t('passport.copy')}</button>
        </div>
        <div class="hint" style="word-break:break-all">${escapeHtml(me.passportId || '')}</div>
      </div>`;
    const intro = `<h2>${t('passport.title')}</h2>
      <p style="color:var(--text-secondary);font-size:14px;margin:0 0 12px">${t('passport.intro')}</p>`;

    if (!me.passportId) {
      inner.innerHTML = `${intro}
        <div class="divider"></div>
        <h3>${t('passport.createHeading')}</h3>
        <p style="color:var(--text-secondary);font-size:14px;margin:0 0 12px">${t('passport.createIntro')}</p>
        <div class="field"><label>${t('passport.currentPassword')}</label><input class="input" id="pp-create-pw" type="password" autocomplete="current-password"></div>
        <div class="field"><label>${t('passport.authenticatorCodeOptional')}</label><input class="input" id="pp-create-code" autocomplete="one-time-code"></div>
        <button class="btn btn-primary" id="pp-create">${t('passport.createButton')}</button>`;
      const createBtn = inner.querySelector('#pp-create');
      createBtn.addEventListener('click', async () => {
        createBtn.disabled = true;
        const currentPassword = inner.querySelector('#pp-create-pw').value;
        const code = inner.querySelector('#pp-create-code').value.trim();
        try {
          const cred = await currentCredential(me, currentPassword);
          const seed = await generateSeed();
          const keys = await deriveKeys(seed);
          const bundle = await passportBundle(seed, keys, cred);
          const res = await api.passportAttach({
            ...bundle, ...(await proveWith(keys, 'attach')), ...currentCredentialField(cred), ...(code ? { code } : {}),
          });
          await cacheSeed(me.id, seed);
          me.passportId = res.user.passportId;
          toast(t('passport.created'));
          renderPassport(inner);
        } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); } finally { createBtn.disabled = false; }
      });
      return;
    }

    const split = me.authMode === 'split';
    const strengthenBlock = split
      ? `<div class="divider"></div><div class="hint">${t('passport.strengthenDone')}</div>`
      : `
      <div class="divider"></div>
      <h3>${t('passport.strengthenHeading')}</h3>
      <p style="color:var(--text-secondary);font-size:14px;margin:0 0 8px">${t('passport.strengthenIntro')}</p>
      <div class="hint" style="color:var(--yellow);margin-bottom:12px">${t('passport.strengthenAndroidWarning')}</div>
      <div class="field"><label>${t('passport.currentPassword')}</label><input class="input" id="pp-up-cur" type="password" autocomplete="current-password"></div>
      <div class="field"><label>${t('passport.strengthenNewPassword')}</label><input class="input" id="pp-up-new" type="password" autocomplete="new-password"></div>
      <div class="field"><label>${t('passport.strengthenRepeat')}</label><input class="input" id="pp-up-new2" type="password" autocomplete="new-password"></div>
      ${me.totpEnabled ? `<div class="field"><label>${t('auth.codeLabel')}</label><input class="input" id="pp-up-code" autocomplete="one-time-code"></div>` : ''}
      <button class="btn btn-primary" id="pp-upgrade">${t('passport.strengthenButton')}</button>`;

    inner.innerHTML = `${intro}
      ${idBlock}
      <div class="divider"></div>
      ${seedBytes ? `
      <h3>${t('passport.exportHeading')}</h3>
      <div class="hint" id="pp-status">${exportedAt ? t('passport.lastExported', { date: new Date(exportedAt).toLocaleString() }) : t('passport.neverExported')}</div>
      <div class="field"><label>${t('passport.passphraseLabel', { min: MIN_PASSPHRASE_LENGTH })}</label><input class="input" id="pp-pass" type="password" autocomplete="new-password"></div>
      <div class="field"><label>${t('passport.passphraseConfirm')}</label><input class="input" id="pp-pass2" type="password" autocomplete="new-password"></div>
      <button class="btn btn-primary" id="pp-export">${t('passport.exportButton')}</button>
      ${strengthenBlock}`
      : `<div class="hint">${t('passport.noSeedOnDevice')}</div>
      <div class="divider"></div>
      <h3>${t('passport.restoreHeading')}</h3>
      <p style="color:var(--text-secondary);font-size:14px;margin:0 0 8px">${t('passport.restoreIntro')}</p>
      ${split ? '' : `<div class="hint" style="margin-bottom:12px">${t('passport.strengthenNeedsRestore')}</div>`}
      <div class="field"><label>${t('auth.passportFileLabel')}</label><input class="input" id="pp-rs-file" type="file" accept=".mcpass,application/json"></div>
      <div class="field"><label>${t('auth.passportPassphraseLabel')}</label><input class="input" id="pp-rs-pass" type="password" autocomplete="off"></div>
      <div class="field"><label>${t('passport.currentPassword')}</label><input class="input" id="pp-rs-pw" type="password" autocomplete="current-password"><div class="hint">${t('passport.restorePasswordHint')}</div></div>
      <div class="field"><label>${t('passport.newPassword')}</label><input class="input" id="pp-rs-new" type="password" autocomplete="new-password"></div>
      <div class="field"><label>${t('passport.strengthenRepeat')}</label><input class="input" id="pp-rs-new2" type="password" autocomplete="new-password"></div>
      <button class="btn btn-primary" id="pp-restore">${t('passport.restoreButton')}</button>`}`;

    inner.querySelector('#pp-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(me.passportId || ''); toast(t('passport.copied')); } catch { /* clipboard blocked */ }
    });
    if (!seedBytes) {
      const restoreBtn = inner.querySelector('#pp-restore');
      restoreBtn.addEventListener('click', async () => {
        const password = inner.querySelector('#pp-rs-pw').value;
        const newPassword = inner.querySelector('#pp-rs-new').value;
        if (password) {
          if (newPassword.length < MIN_PASSWORD_LENGTH) { toast(t('auth.passwordTooShort'), { type: 'error' }); return; }
          if (newPassword !== inner.querySelector('#pp-rs-new2').value) { toast(t('passport.strengthenMismatch'), { type: 'error' }); return; }
          if (newPassword.normalize('NFKC') === password.normalize('NFKC')) { toast(t('passport.strengthenSamePassword'), { type: 'error' }); return; }
        }
        const restore = await showWorking(restoreBtn);
        try {
          let seed;
          try {
            ({ seed } = await readFileWithPassphrase(inner.querySelector('#pp-rs-file').files[0], inner.querySelector('#pp-rs-pass').value));
          } catch { throw new Error(t('auth.passportBadFile')); }
          if (!(await seedMatchesAccount(seed, me.passportId))) throw new Error(t('passport.restoreWrongPassport'));
          if (password) await changePasswordWithBackup(me, seed, password, newPassword);
          await cacheSeed(me.id, seed);
          toast(t(password ? 'passport.restored' : 'passport.restoredLocalOnly'), { ttl: 8000 });
          renderPassport(inner);
        } catch (err) {
          toast(apiErrorMessage(err), { type: 'error' });
        } finally { restore(); }
      });
      return;
    }

    const exportBtn = inner.querySelector('#pp-export');
    exportBtn.addEventListener('click', async () => {
      const pass = inner.querySelector('#pp-pass').value;
      if (pass.length < MIN_PASSPHRASE_LENGTH) { toast(t('passport.passphraseTooShort', { min: MIN_PASSPHRASE_LENGTH }), { type: 'error' }); return; }
      if (pass !== inner.querySelector('#pp-pass2').value) { toast(t('passport.passphraseMismatch'), { type: 'error' }); return; }
      exportBtn.disabled = true;
      try {
        await downloadPassportFile(seedBytes, pass);
        markExported(me.id);
        toast(t('passport.exported'));
        renderPassport(inner);
      } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); } finally { exportBtn.disabled = false; }
    });

    if (split) return;
    const upBtn = inner.querySelector('#pp-upgrade');
    upBtn.addEventListener('click', async () => {
      const currentPassword = inner.querySelector('#pp-up-cur').value;
      const newPassword = inner.querySelector('#pp-up-new').value;
      const code = inner.querySelector('#pp-up-code')?.value.trim();
      if (newPassword.length < MIN_PASSWORD_LENGTH) { toast(t('auth.passwordTooShort'), { type: 'error' }); return; }
      if (newPassword !== inner.querySelector('#pp-up-new2').value) { toast(t('passport.strengthenMismatch'), { type: 'error' }); return; }
      // The server saw the current password at every legacy sign-in, so keys derived from it would not be secret from it.
      if (newPassword.normalize('NFKC') === currentPassword.normalize('NFKC')) { toast(t('passport.strengthenSamePassword'), { type: 'error' }); return; }
      const done = await showWorking(upBtn);
      try {
        const next = await splitCredential(newPassword);
        const res = await api.upgradeCredentials({
          currentPassword, authKey: next.authKey, authSalt: next.authSalt, backup: await wrapFor(seedBytes, next), ...(code ? { code } : {}),
        });
        me.authMode = res.user.authMode;
        toast(t('passport.strengthened'), { ttl: 8000 });
        renderPassport(inner);
      } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); } finally { done(); }
    });
  }

  function deviceLabel(ua) {
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Electron\//.test(ua) ? 'Desktop app' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    return [browser, os].filter(Boolean).join(' · ') || t('userSettings.deviceUnknown');
  }

  async function renderDevices(inner) {
    inner.innerHTML = `<h2>${t('userSettings.devicesTab')}</h2><div class="hint">${t('userSettings.devicesHint')}</div><div id="dev-list" style="margin-top:16px"></div>`;
    const list = inner.querySelector('#dev-list');
    const load = async () => {
      let sessions;
      try { sessions = (await api.listSessions()).sessions; } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); return; }
      const when = (iso) => new Date(iso).toLocaleString();
      list.innerHTML = sessions.map((s) => `
        <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border,#0003);text-align:left;max-width:640px">
          <div style="flex:1;min-width:0">
            <b>${escapeHtml(deviceLabel(s.userAgent))}</b>
            ${s.current ? `<span class="hint"> — ${t('userSettings.deviceThis')}</span>` : (s.online ? `<span class="hint"> — ${t('userSettings.deviceActiveNow')}</span>` : '')}
            <div class="hint">${escapeHtml(s.ip || '—')} · ${t('userSettings.deviceLastActive')} ${escapeHtml(when(s.lastUsedAt))}</div>
            <div class="hint">${t('userSettings.deviceSignedIn')} ${escapeHtml(when(s.createdAt))}</div>
          </div>
          ${s.current ? '' : `<button class="btn btn-danger" data-kick="${s.id}">${t('userSettings.deviceSignOut')}</button>`}
        </div>`).join('') + (sessions.length > 1 ? `<button class="btn btn-danger" id="dev-kick-all" style="margin-top:16px">${t('userSettings.deviceSignOutOthers')}</button>` : '');
      list.querySelectorAll('[data-kick]').forEach((b) => b.addEventListener('click', async () => {
        try { await api.revokeSession(b.dataset.kick); toast(t('userSettings.deviceSignedOutToast')); load(); } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
      }));
      list.querySelector('#dev-kick-all')?.addEventListener('click', async () => {
        try { await api.revokeOtherSessions(); toast(t('userSettings.deviceSignedOutToast')); load(); } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); }
      });
    };
    load();
  }

  function renderPrivacy(inner) {
    const me = state.me;
    inner.innerHTML = `
      <h2>${t('userSettings.privacySafetyTab')}</h2>
      <div class="field">
        <label>${t('userSettings.whoCanDmLabel')}</label>
        <select class="select" id="f-dm-privacy">
          <option value="everyone" ${me.dmPrivacy === 'everyone' ? 'selected' : ''}>${t('userSettings.everyoneOption')}</option>
          <option value="friends" ${me.dmPrivacy === 'friends' ? 'selected' : ''}>${t('userSettings.friendsOnlyOption')}</option>
          <option value="none" ${me.dmPrivacy === 'none' ? 'selected' : ''}>${t('userSettings.noOneOption')}</option>
        </select>
      </div>
      <div class="field">
        <label>${t('userSettings.whoCanViewProfileLabel')}</label>
        <select class="select" id="f-profile-privacy">
          <option value="everyone" ${me.profilePrivacy === 'everyone' ? 'selected' : ''}>${t('userSettings.everyoneOption')}</option>
          <option value="friends" ${me.profilePrivacy === 'friends' ? 'selected' : ''}>${t('userSettings.friendsOnlyOption')}</option>
        </select>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="f-discoverable" ${me.discoverable !== false ? 'checked' : ''}>
        <span>${t('userSettings.discoverableCheckbox')}</span>
      </label>

      <h2 style="margin-top:32px">${t('passport.changePasswordHeading')}</h2>
      <div id="pw-section"></div>

      <h2 style="margin-top:32px">${t('userSettings.twoFactorAuthHeading')}</h2>
      <div id="totp-section"></div>`;

    const savePrivacy = (field) => async (value) => {
      const res = await api.updateMe({ [field]: value });
      Object.assign(state.me, res.user);
      bus.emit('state:me');
    };
    autosave(inner.querySelector('#f-dm-privacy'), savePrivacy('dmPrivacy'));
    autosave(inner.querySelector('#f-profile-privacy'), savePrivacy('profilePrivacy'));
    autosave(inner.querySelector('#f-discoverable'), savePrivacy('discoverable'));

    renderChangePassword(inner.querySelector('#pw-section'));
    renderTotpSection(inner.querySelector('#totp-section'));
  }

  async function renderChangePassword(host) {
    const me = state.me;
    const seed = me.passportId ? await getVerifiedSeed(me) : null;
    const noKey = !!me.passportId && !seed;
    if (!host.isConnected) return;
    host.innerHTML = `
      ${noKey ? `<div class="hint" style="margin-bottom:12px">${t('passport.noSeedOnDevice')}</div>` : ''}
      <div class="field"><label>${t('passport.currentPassword')}</label><input class="input" id="pw-cur" type="password" autocomplete="current-password"></div>
      <div class="field"><label>${t('passport.newPassword')}</label><input class="input" id="pw-new" type="password" autocomplete="new-password"></div>
      <div class="field"><label>${t('passport.strengthenRepeat')}</label><input class="input" id="pw-new2" type="password" autocomplete="new-password"></div>
      ${noKey ? `<label class="checkbox-row"><input type="checkbox" id="pw-drop">${t('passport.dropBackupWarning')}</label>` : ''}
      <button class="btn btn-primary" id="pw-change" ${noKey ? 'disabled' : ''}>${t('passport.changePasswordButton')}</button>`;
    const btn = host.querySelector('#pw-change');
    if (noKey) {
      const drop = host.querySelector('#pw-drop');
      drop.addEventListener('change', () => { btn.disabled = !drop.checked; });
    }
    btn.addEventListener('click', async () => {
      const currentPassword = host.querySelector('#pw-cur').value;
      const newPassword = host.querySelector('#pw-new').value;
      if (newPassword.length < MIN_PASSWORD_LENGTH) { toast(t('auth.passwordTooShort'), { type: 'error' }); return; }
      if (newPassword !== host.querySelector('#pw-new2').value) { toast(t('passport.strengthenMismatch'), { type: 'error' }); return; }
      if (newPassword.normalize('NFKC') === currentPassword.normalize('NFKC')) { toast(t('passport.strengthenSamePassword'), { type: 'error' }); return; }
      if (!(await confirmPasswordChange(me, !seed && !!me.passportId))) return;
      const done = await showWorking(btn);
      try {
        if (seed) await changePasswordWithBackup(me, seed, currentPassword, newPassword);
        else await changePasswordDroppingBackup(me, currentPassword, newPassword);
        toast(t('passport.passwordChanged'));
        renderChangePassword(host);
      } catch (err) { toast(apiErrorMessage(err), { type: 'error' }); } finally { done(); }
    });
  }

  function renderTotpSection(host) {
    if (totpStep === 'recovery') {
      host.innerHTML = `
        <p style="color:var(--text-secondary);font-size:14px">
          ${t('userSettings.totpEnabledNowInfo')}
        </p>
        <div class="totp-recovery-codes">${totpRecoveryCodes.map((c) => `<code>${escapeHtml(c)}</code>`).join('')}</div>
        <button class="btn btn-primary" id="totp-done">${t('userSettings.doneButton')}</button>`;
      host.querySelector('#totp-done').addEventListener('click', () => {
        totpStep = 'idle'; totpRecoveryCodes = null; render();
      });
      return;
    }

    if (totpStep === 'setup') {
      host.innerHTML = `
        <p style="color:var(--text-secondary);font-size:14px">
          ${t('userSettings.totpScanInfo')}
        </p>
        <img class="totp-qr" src="${totpSetupData.qrDataUrl}" alt="2FA QR code" width="180" height="180">
        <p class="hint" style="font-size:12px;color:var(--text-faint)">${t('userSettings.totpManualKeyHint')} <code>${escapeHtml(totpSetupData.secret)}</code></p>
        <div class="field">
          <label for="totp-code">${t('userSettings.sixDigitCodeLabel')}</label>
          <input class="input" id="totp-code" type="text" inputmode="numeric" maxlength="6" style="max-width:160px">
        </div>
        <div class="field">
          <label for="totp-password">${t('userSettings.totpPasswordLabel')}</label>
          <input class="input" id="totp-password" type="password" autocomplete="current-password" style="max-width:260px">
        </div>
        <div class="error-text" id="totp-error"></div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-primary" id="totp-confirm">${t('userSettings.confirmEnableButton')}</button>
          <button class="btn btn-ghost" id="totp-cancel">${t('common.cancel')}</button>
        </div>`;
      host.querySelector('#totp-cancel').addEventListener('click', () => { totpStep = 'idle'; totpSetupData = null; render(); });
      host.querySelector('#totp-confirm').addEventListener('click', async () => {
        const code = host.querySelector('#totp-code').value.trim();
        const password = host.querySelector('#totp-password').value;
        if (!password) { host.querySelector('#totp-error').textContent = t('userSettings.totpPasswordLabel'); return; }
        try {
          const cred = await currentCredential(state.me, password);
          const res = await api.enable2fa(code, currentCredentialField(cred));
          totpStep = 'recovery';
          totpRecoveryCodes = res.recoveryCodes;
          state.me.totpEnabled = true;
          bus.emit('state:me');
          render();
        } catch (err) { host.querySelector('#totp-error').textContent = apiErrorMessage(err, t('userSettings.invalidCode')); }
      });
      return;
    }

    if (state.me.totpEnabled) {
      host.innerHTML = `
        <p style="color:var(--text-secondary);font-size:14px">${t('userSettings.totpEnabledInfo')}</p>
        <div class="field">
          <label for="totp-disable-code">${t('userSettings.enterCodeToDisableLabel')}</label>
          <input class="input" id="totp-disable-code" type="text" inputmode="numeric" maxlength="6" style="max-width:160px">
        </div>
        <div class="error-text" id="totp-error"></div>
        <button class="btn btn-danger" id="totp-disable">${t('userSettings.disable2faButton')}</button>`;
      host.querySelector('#totp-disable').addEventListener('click', async () => {
        const code = host.querySelector('#totp-disable-code').value.trim();
        try {
          await api.disable2fa(code);
          state.me.totpEnabled = false;
          bus.emit('state:me');
          toast(t('userSettings.totpDisabledToast'));
          render();
        } catch (err) { host.querySelector('#totp-error').textContent = apiErrorMessage(err, t('userSettings.invalidCode')); }
      });
      return;
    }

    host.innerHTML = `
      <p style="color:var(--text-secondary);font-size:14px">
        ${t('userSettings.totpRequireInfo')}
      </p>
      <button class="btn btn-primary" id="totp-start">${t('userSettings.enable2faButton')}</button>`;
    host.querySelector('#totp-start').addEventListener('click', async () => {
      try {
        totpSetupData = await api.setup2fa();
        totpStep = 'setup';
        render();
      } catch (err) { toast(apiErrorMessage(err, t('userSettings.couldNotStart2fa')), { type: 'error' }); }
    });
  }

  async function doLogout() {
    try { await api.logout(); } catch { /* ignore */ }
    clearCachedIdentity();
    location.reload();
  }

  render();
  return { close };
}
