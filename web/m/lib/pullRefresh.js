import { t } from '../../js/i18n.js';
import { toast } from '../../js/utils.js';
import { ws } from '../../js/ws.js';

// Pulling up past the end of a scroller (nothing further to scroll to) asks the server for newer content.
export function wirePullRefresh(scroller, onRefresh, { enabled = () => true, threshold = 70 } = {}) {
  const atEnd = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 2;
  let pull = null;
  scroller.addEventListener('touchstart', (e) => {
    pull = enabled() && atEnd() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, max: 0 } : null;
  }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (!pull) return;
    if (!atEnd()) { pull = null; return; }
    const dy = pull.y - e.touches[0].clientY;
    if (Math.abs(e.touches[0].clientX - pull.x) > dy) return;
    pull.max = Math.max(pull.max, dy);
  }, { passive: true });
  scroller.addEventListener('touchend', () => {
    const done = pull && pull.max >= threshold;
    pull = null;
    if (!done) return;
    toast(t('m.refreshing'));
    ws.reconnectNow();
    onRefresh();
  }, { passive: true });
}
