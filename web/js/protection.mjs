// Channel protection switches: a deterrent against casual leaks, not secrecy.
// Bits mirror server/lib/protection.js.
export const PROTECT = Object.freeze({
  capture: 1, notifyText: 2, copy: 4, download: 8, downloadAll: 16, outside: 32, watermark: 64, appOnly: 128,
});

export const SUPPORTED_TYPES = new Set(['public', 'private', 'announcement', 'readonly', 'forum', 'notes']);

export function clientEnv(win) {
  const bridge = win.MeshCrowdAndroid || win.dismeshClient || null;
  return {
    app: !!bridge,
    // Called as a method: the Android JavascriptInterface refuses a detached function.
    capture: typeof bridge?.setScreenProtection === 'function' ? (on) => bridge.setScreenProtection(!!on) : null,
  };
}

export function gateFor(flags, env) {
  if (!env.app) return flags & PROTECT.appOnly ? 'browser' : null;
  return flags & PROTECT.capture && !env.capture ? 'update' : null;
}

// For lists that quote a message away from its channel (search, bookmarks, activity).
export function hiddenOutside(item, env) {
  const flags = item.protectFlags || 0;
  return !!(item.protected || flags & PROTECT.outside || gateFor(flags, env));
}

export const shownFlags = (items, isHidden) => items.reduce((all, item) => (isHidden(item) ? all : all | (item.protectFlags || 0)), 0);

// A feed entry is captured on arrival; the channel's switches may have changed since.
export function withLiveFlags(item, lookup) {
  if (item.scopeType !== 'channel' || !item.serverId) return item;
  return { ...item, protectFlags: (item.protectFlags || 0) | lookup(item.serverId, item.scopeId) };
}

const classHolders = new WeakMap(); // element -> Map(class name -> holder count)

// Two slots can cover the same element: a class goes only when its last holder lets go.
export function holdClass(el, name) {
  const counts = classHolders.get(el) || new Map();
  classHolders.set(el, counts);
  counts.set(name, (counts.get(name) || 0) + 1);
  el.classList.add(name);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    counts.set(name, counts.get(name) - 1);
    if (!counts.get(name)) el.classList.remove(name);
  };
}

export function canDownload(flags, previewable) {
  if (!(flags & PROTECT.download)) return true;
  return !previewable && !(flags & PROTECT.downloadAll);
}

// One entry per surface showing protected content ('main', 'panel', 'viewer', ...). Capture blocking
// is the union over all of them; the other switches apply to the slot's own element.
// onApply returns the function that undoes exactly what it did for that slot.
export function createRegistry({ capture, onApply }) {
  const slots = new Map();
  let capturing = false;
  const flags = () => [...slots.values()].reduce((all, entry) => all | entry.flags, 0);

  function sync() {
    const want = !!(flags() & PROTECT.capture);
    if (want === capturing) return;
    capturing = want;
    capture(want);
  }

  function drop(slot) {
    const entry = slots.get(slot);
    if (!entry) return;
    slots.delete(slot);
    entry.undo?.();
  }

  return {
    flags,
    set(slot, el, next = 0) {
      const entry = slots.get(slot);
      if (entry && entry.el === el && entry.flags === next) return;
      drop(slot);
      if (next) slots.set(slot, { el, flags: next, undo: onApply(el, next) });
      sync();
    },
    clear(slot) { drop(slot); sync(); },
    clearPrefix(prefix) {
      for (const slot of [...slots.keys()]) if (slot.startsWith(prefix)) drop(slot);
      sync();
    },
  };
}
