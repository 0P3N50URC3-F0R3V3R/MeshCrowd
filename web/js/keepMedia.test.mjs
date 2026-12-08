import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setHtmlKeepingMedia } from './keepMedia.mjs';

const media = (tag, src) => ({
  tagName: tag, replacedBy: null,
  getAttribute: (a) => (a === 'src' ? src : null),
  replaceWith(el) { this.replacedBy = el; },
});

test('keeps loaded elements with the same source, one for one', () => {
  const old = [media('VIDEO', '/a.mp4'), media('VIDEO', '/a.mp4'), media('IMG', '/gone.png')];
  const fresh = [media('VIDEO', '/a.mp4'), media('VIDEO', '/a.mp4'), media('VIDEO', '/a.mp4'), media('IMG', '/new.png')];
  let current = old;
  setHtmlKeepingMedia({ querySelectorAll: () => current, set innerHTML(v) { current = fresh; } }, '');
  assert.deepEqual(fresh.map((e) => e.replacedBy), [old[0], old[1], null, null]);
});
