'use strict';

const { contextBridge, ipcRenderer } = require('electron');

let windowState = { hidden: false, focused: true, notifyWhenHidden: true, notifyWhenUnfocused: false };
ipcRenderer.on('dismesh:window-state', (event, st) => { windowState = st; });

contextBridge.exposeInMainWorld('dismeshClient', {
  isUserLooking: () => !(windowState.hidden && windowState.notifyWhenHidden) && !(!windowState.focused && windowState.notifyWhenUnfocused),
  getConfig: () => ipcRenderer.invoke('dismesh:get-config'),
  setServer: (url) => ipcRenderer.invoke('dismesh:set-server', url),
  forgetServer: () => ipcRenderer.invoke('dismesh:forget-server'),
  getKnownServers: () => ipcRenderer.invoke('dismesh:get-known-servers'),
  forgetKnownServer: (url) => ipcRenderer.invoke('dismesh:forget-known-server', url),
  setSwarmSettings: (settings) => ipcRenderer.invoke('dismesh:set-swarm-settings', settings),
  switchServer: (url) => ipcRenderer.invoke('dismesh:switch-server', url),
  changeServer: () => ipcRenderer.invoke('dismesh:change-server'),
  retryConnect: () => ipcRenderer.invoke('dismesh:retry-connect'),
  getNetworkInterfaces: () => ipcRenderer.invoke('dismesh:get-network-interfaces'),
  openExternal: (url) => ipcRenderer.invoke('dismesh:open-external', url),
  setScreenProtection: (on) => ipcRenderer.send('dismesh:set-screen-protection', !!on),

  getAppSettings: () => ipcRenderer.invoke('dismesh:get-app-settings'),
  setAppSettings: (settings) => ipcRenderer.invoke('dismesh:set-app-settings', settings),
  restartApp: () => ipcRenderer.invoke('dismesh:restart-app'),
  clearCache: () => ipcRenderer.invoke('dismesh:clear-cache'),
  pushNotification: (n) => ipcRenderer.send('dismesh:push-notification', n),
  clearNotifications: (keys) => ipcRenderer.send('dismesh:clear-notifications', keys),
  setTrayLabels: (labels) => ipcRenderer.send('dismesh:set-tray-labels', labels),
  setTrayBadge: (badge) => ipcRenderer.send('dismesh:set-tray-badge', badge),
  setConnectionLost: (lost) => ipcRenderer.send('dismesh:set-connection-lost', !!lost),
  selectDownloadDir: () => ipcRenderer.invoke('dismesh:select-download-dir'),
  showDownload: (id) => ipcRenderer.invoke('dismesh:show-download', id),
  openDownload: (id) => ipcRenderer.invoke('dismesh:open-download', id),
  cancelDownload: (id) => ipcRenderer.invoke('dismesh:cancel-download', id),
  openDownloadDir: () => ipcRenderer.invoke('dismesh:open-download-dir'),
  onDownloadEvent: (cb) => ipcRenderer.on('dismesh:download-event', (event, d) => cb(d)),
  getUpdates: () => ipcRenderer.invoke('dismesh:updates-get'),
  setUpdates: (s) => ipcRenderer.invoke('dismesh:updates-set', s),
  checkUpdates: () => ipcRenderer.invoke('dismesh:updates-check'),
  applyUpdate: () => ipcRenderer.invoke('dismesh:updates-apply'),
  setCallActive: (on) => ipcRenderer.send('dismesh:set-call-active', !!on),
  onNavigateTo: (cb) => ipcRenderer.on('dismesh:navigate-to', (event, n) => cb(n)),
  onRequestLogout: (cb) => ipcRenderer.on('dismesh:request-logout', () => cb()),
  onTrayAction: (cb) => ipcRenderer.on('dismesh:tray-action', (event, action) => cb(action)),
});
