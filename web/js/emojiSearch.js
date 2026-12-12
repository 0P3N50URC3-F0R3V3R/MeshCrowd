import { EMOJI_CATEGORIES } from './emoji-data.js';
import { EMOJI_NAMES } from './emojiNames.js';
import { EMOJI_SHORTCODES } from './emojiShortcodes.js';

// Built-in emoji matching a query by shortcode, Unicode name or category label.
export function searchEmoji(query) {
  const q = query.trim().toLowerCase().replace(/^:|:$/g, '');
  if (!q) return [];
  const words = q.split(/[\s_]+/).filter(Boolean);
  const found = new Set();
  for (const [name, glyph] of Object.entries(EMOJI_SHORTCODES)) if (name.includes(q)) found.add(glyph);
  for (const [glyph, name] of Object.entries(EMOJI_NAMES)) if (words.every((w) => name.includes(w))) found.add(glyph);
  for (const cat of EMOJI_CATEGORIES) if (cat.id !== 'all' && cat.label.toLowerCase().includes(q)) cat.emoji.forEach((e) => found.add(e));
  return [...found];
}
