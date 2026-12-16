import test from 'node:test';
import assert from 'node:assert/strict';

const node = () => Object.assign(new EventTarget(), {
  style: { setProperty() {} },
  classList: { add() {} },
  getBoundingClientRect: () => ({ left: 0, width: 400, bottom: 800 }),
});
const layers = [];
globalThis.location = { pathname: '/m/' };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
globalThis.window = Object.assign(new EventTarget(), { innerHeight: 800 });
globalThis.document = Object.assign(new EventTarget(), {
  createElement: () => Object.assign(node(), {
    firstChild: node(),
    lastChild: node(),
    remove() { layers.splice(layers.indexOf(this), 1); },
  }),
  body: { appendChild: (el) => layers.push(el) },
});

const { wirePullRefresh } = await import('./pullRefresh.js');

const touch = (target, type, x, y) => target.dispatchEvent(Object.assign(new Event(type), { touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] }));

test('smudge goes away when the touched element is repainted out of the list mid-pull', async () => {
  const scroller = Object.assign(node(), { scrollHeight: 800, scrollTop: 0, clientHeight: 800 });
  const row = node();
  wirePullRefresh(scroller, () => {});
  // A real scroller sees a row's events only by bubbling, which stops once the row is detached.
  scroller.dispatchEvent(Object.defineProperty(Object.assign(new Event('touchstart'), { touches: [{ clientX: 20, clientY: 700 }] }), 'target', { value: row }));
  touch(row, 'touchmove', 20, 670);
  touch(scroller, 'touchmove', 20, 670);
  assert.equal(layers.length, 1);
  touch(row, 'touchend');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(layers.length, 0);
});
