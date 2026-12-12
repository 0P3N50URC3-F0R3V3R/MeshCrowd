import { bus } from '../../js/bus.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { escapeHtml } from '../../js/utils.js';
import { getServerDetail } from '../../js/state.js';
import { protect, unprotect, gateOf, gateHtml, channelFlags } from '../../js/protectionDom.js';
import { nav } from '../router.js';
import { ensureServerDetail } from '../data.js';
import { handleError } from '../lib/errors.js';

let screens = 0;

// Wraps a screen that shows one channel's content: gates clients that may not open it, applies its
// protection while the screen is visible, and rebuilds the screen when the owner changes the switches.
export function guarded(mount) {
  return (el, params) => {
    if (!params.channelId || params.kind === 'dm') return mount(el, params);
    const slot = `m:${++screens}`;
    let host = null;
    let handle = null;
    let flags = null;
    let visible = true;
    let destroyed = false;

    const current = () => channelFlags(params.serverId, params.channelId);
    const cover = () => { if (host) protect(slot, host, visible && !gateOf(flags) ? flags : 0); };

    function build() {
      handle?.destroy?.();
      handle = null;
      flags = current();
      const next = document.createElement('div');
      next.className = 'm-guard';
      const old = host;
      host = next;
      // Covered before the content is written; the old content is removed in the same task.
      cover();
      if (old) old.remove();
      el.appendChild(next);
      const gate = gateOf(flags);
      if (!gate) { handle = mount(next, params) || {}; return; }
      const name = getServerDetail(params.serverId)?.channels.find((c) => c.id === params.channelId)?.name || '';
      next.innerHTML = `<div class="m-header"><button class="m-icon-btn" id="m-back" aria-label="${t('m.back')}">${icons.arrowLeft(22)}</button><h1>${escapeHtml(name)}</h1></div>${gateHtml(gate)}`;
      next.querySelector('#m-back').addEventListener('click', () => nav.back());
    }

    const off = bus.on('state:serverDetail', (serverId) => {
      if (destroyed || !visible || !host || serverId !== params.serverId || current() === flags) return;
      build();
    });

    if (getServerDetail(params.serverId)) build();
    else {
      ensureServerDetail(params.serverId, params.channelId).then(() => { if (!destroyed) build(); })
        .catch((err) => handleError(err, 'm.loadFailed'));
    }

    return {
      destroy() { destroyed = true; off(); handle?.destroy?.(); unprotect(slot); },
      onShow() {
        visible = true;
        if (host && current() !== flags) build();
        else { cover(); handle?.onShow?.(); }
      },
      onHide() { visible = false; handle?.onHide?.(); unprotect(slot); },
    };
  };
}
