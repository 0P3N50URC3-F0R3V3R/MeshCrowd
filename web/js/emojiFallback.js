// Phone keyboards offer emoji newer than an older PC's emoji font, which then shows empty boxes. Such
// PCs get a bundled Noto font, fetched only when used. It sits after the system emoji family in the
// font stacks, so only missing glyphs come from it. Android is left alone: there it would win every emoji.
import { isEmojiSupported } from './emojiSupport.js';

const NEWEST = '\u{1FAE9}'; // Unicode 16

export function installEmojiFallback() {
  if (/Android/.test(navigator.userAgent) || isEmojiSupported(NEWEST)) return;
  const style = document.createElement('style');
  // No ASCII in the range: the font's digit glyphs must never replace text digits.
  style.textContent = `@font-face { font-family: 'MC Emoji'; src: url('/assets/fonts/noto-color-emoji.woff2') format('woff2'); font-display: swap; unicode-range: U+200D, U+203C-3299, U+1F000-1FAFF, U+E0020-E007F; }`;
  document.head.appendChild(style);
}
