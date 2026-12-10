import test from 'node:test';
import assert from 'node:assert/strict';
import { createPressGuard } from './pressGuard.mjs';

const tick = () => new Promise((r) => setTimeout(r, 5));
function setup() {
  const doc = new EventTarget();
  const win = new EventTarget();
  const inside = {};
  const container = { contains: (n) => n === inside };
  let draws = 0;
  const render = createPressGuard(doc, win)(container, () => { draws += 1; });
  const down = (target, button = 0) => {
    const e = new Event('pointerdown');
    Object.defineProperties(e, { target: { value: target }, button: { value: button } });
    doc.dispatchEvent(e);
  };
  return { doc, win, inside, render, down, draws: () => draws };
}

test('renders at once when nothing is pressed or the press is elsewhere', () => {
  const s = setup();
  s.render();
  s.down({});
  s.render();
  assert.equal(s.draws(), 2);
});

test('waits for the release of a press inside, then renders once', async () => {
  const s = setup();
  s.down(s.inside);
  s.render();
  s.render();
  assert.equal(s.draws(), 0);
  s.doc.dispatchEvent(new Event('pointerup'));
  assert.equal(s.draws(), 0, 'the click has to be dispatched before the rebuild');
  await tick();
  assert.equal(s.draws(), 1);
});

test('a cancelled press, a context menu or a lost window releases too', async () => {
  for (const [bus, type] of [['doc', 'pointercancel'], ['doc', 'contextmenu'], ['win', 'blur']]) {
    const s = setup();
    s.down(s.inside);
    s.render();
    s[bus].dispatchEvent(new Event(type));
    await tick();
    assert.equal(s.draws(), 1, type);
  }
});

test('a right button press does not hold renders', () => {
  const s = setup();
  s.down(s.inside, 2);
  s.render();
  assert.equal(s.draws(), 1);
});

test('cancel drops a pending render', async () => {
  const s = setup();
  s.down(s.inside);
  s.render();
  s.render.cancel();
  s.doc.dispatchEvent(new Event('pointerup'));
  await tick();
  assert.equal(s.draws(), 0);
});
