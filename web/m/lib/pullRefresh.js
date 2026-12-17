import { ws } from '../../js/ws.js';

// Pulling up past the end of a scroller (nothing further to scroll to) asks the server for newer content.
// A soft colour smudge rises from the bottom edge under the finger while pulling and fades on release; past
// the threshold a small translucent spinner then sits where the pull ended until the refresh settles.
export function wirePullRefresh(scroller, onRefresh, { enabled = () => true, threshold = 70 } = {}) {
  const atEnd = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 2;
  let pull = null;
  let layer = null;
  let busy = false;

  const place = (el) => {
    const r = scroller.getBoundingClientRect();
    el.style.left = `${r.left}px`;
    el.style.width = `${r.width}px`;
    el.style.bottom = `${Math.max(0, window.innerHeight - r.bottom)}px`;
    return r;
  };
  const show = () => {
    if (layer) return layer;
    layer = document.createElement('div');
    layer.className = 'm-pull';
    layer.innerHTML = '<div class="m-pull-smudge"></div><div class="m-pull-spin" hidden></div>';
    document.body.appendChild(layer);
    return layer;
  };
  const drop = () => { layer?.remove(); layer = null; };
  const paintPull = (x, dy) => {
    const el = show();
    const r = place(el);
    const k = Math.min(1, dy / threshold);
    const smudge = el.firstChild;
    smudge.style.transform = `translate(${Math.round(x - r.left)}px, ${Math.round(70 - Math.min(dy, 140) * 0.5)}px)`;
    smudge.style.opacity = String(0.25 + 0.6 * k);
    smudge.style.setProperty('--k', String(0.7 + 0.5 * k));
  };

  scroller.addEventListener('touchstart', (e) => {
    if (!busy) drop();
    pull = !busy && enabled() && atEnd() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, max: 0, lastX: e.touches[0].clientX } : null;
    // A repaint may detach the touched node mid-pull; its events then stop bubbling to the scroller.
    if (pull) {
      e.target.addEventListener('touchmove', move, { passive: true });
      e.target.addEventListener('touchend', end, { passive: true });
      e.target.addEventListener('touchcancel', end, { passive: true });
    }
  }, { passive: true });
  const move = (e) => {
    if (!pull) return;
    if (!atEnd()) { pull = null; drop(); return; }
    const dy = pull.y - e.touches[0].clientY;
    if (Math.abs(e.touches[0].clientX - pull.x) > dy) return;
    pull.max = Math.max(pull.max, dy);
    pull.lastX = e.touches[0].clientX;
    if (dy > 4) paintPull(pull.lastX, dy);
  };
  const end = (e) => {
    e.currentTarget.removeEventListener('touchmove', move);
    e.currentTarget.removeEventListener('touchend', end);
    e.currentTarget.removeEventListener('touchcancel', end);
    const done = pull && pull.max >= threshold;
    const x = pull?.lastX;
    pull = null;
    if (!done) { if (layer) { layer.classList.add('m-pull-out'); const l = layer; layer = null; setTimeout(() => l.remove(), 250); } return; }
    busy = true;
    const el = show();
    place(el);
    el.classList.add('m-pull-busy');
    const spin = el.lastChild;
    spin.hidden = false;
    spin.style.left = `${Math.round(x - el.getBoundingClientRect().left)}px`;
    ws.reconnectNow();
    const started = Date.now();
    Promise.resolve().then(onRefresh).catch(() => {}).then(() => {
      setTimeout(() => { busy = false; if (layer === el) { el.classList.add('m-pull-out'); layer = null; setTimeout(() => el.remove(), 250); } }, Math.max(0, 600 - (Date.now() - started)));
    });
  };
}
