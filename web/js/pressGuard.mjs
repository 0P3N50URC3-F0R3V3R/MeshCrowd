// Rebuilding a list while the mouse button is down on it destroys the pressed element, and the browser
// then never fires the click. Renders asked for during such a press run right after it.
export function createPressGuard(doc, win) {
  let pressed = null;
  const pending = new Set();
  const release = () => {
    pressed = null;
    // A timer, so the click that follows the release still reaches the old element.
    setTimeout(() => {
      if (pressed) return;
      const run = [...pending];
      pending.clear();
      for (const fn of run) fn();
    }, 0);
  };
  doc.addEventListener('pointerdown', (e) => { if (e.button === 0) pressed = e.target; }, true);
  for (const type of ['pointerup', 'pointercancel', 'contextmenu']) doc.addEventListener(type, release, true);
  win.addEventListener('blur', release);

  return function guard(container, draw) {
    const render = () => {
      if (pressed && container.contains(pressed)) pending.add(draw);
      else { pending.delete(draw); draw(); }
    };
    render.cancel = () => pending.delete(draw);
    return render;
  };
}

export const holdWhilePressed = typeof document === 'undefined' ? null : createPressGuard(document, window);
