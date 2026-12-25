'use strict';

// Pure decision logic for the tray's notification state (no Electron API), so it can be tested standalone.
const scopeKey = (n) => `${n.scopeType}:${n.scopeId}`;

function pruneRecent(recent, keys) {
  const cleared = new Set(keys);
  return recent.filter((n) => !cleared.has(scopeKey(n)));
}

// Focusing the window with nothing unread means whatever the tray's "Recent" list holds was seen.
function clearRecentOnFocus(unreadCount) {
  return !(unreadCount > 0);
}

// Label keys double as the sign that the loaded page can act on an entry: older servers never send them.
const STATUS_LABEL_KEYS = { online: 'statusOnline', idle: 'statusIdle', dnd: 'statusDnd', invisible: 'statusInvisible' };

// The tray entries that act on the logged-in page; `status` is null until it reports one, `call` outside a call.
function quickMenuItems(labels, status, call) {
  const items = [];
  if (!status) return items;
  if (Object.values(STATUS_LABEL_KEYS).every((k) => labels[k])) {
    const active = status === 'offline' ? 'invisible' : status;
    items.push({ label: labels.status, submenu: Object.entries(STATUS_LABEL_KEYS).map(([value, key]) => ({ action: `status:${value}`, label: labels[key], checked: value === active })) });
  }
  if (call && labels.mute && labels.deafen) {
    items.push({ action: 'mute', label: labels.mute, checked: call.muted }, { action: 'deafen', label: labels.deafen, checked: call.deafened });
  }
  if (labels.settings) items.push({ action: 'settings', label: labels.settings });
  return items;
}

module.exports = { scopeKey, pruneRecent, clearRecentOnFocus, quickMenuItems };
