import test from 'node:test';
import assert from 'node:assert/strict';
import { withEmojiFallback } from './emojiStack.mjs';

test('the bundled emoji family goes before the generic family of both stacks', () => {
  assert.equal(
    withEmojiFallback(':root {\n  --font-stack: Georgia, serif;\n  --chat-font-stack: Arial, sans-serif;\n}'),
    ':root {\n  --font-stack: Georgia, "Segoe UI Emoji", "MC Emoji", serif;\n  --chat-font-stack: Arial, "Segoe UI Emoji", "MC Emoji", sans-serif;\n}',
  );
});

test('other declarations are left alone', () => {
  const css = ':root { --brand: #fff; --chat-font-size: 16px; }';
  assert.equal(withEmojiFallback(css), css);
});
