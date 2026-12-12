import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOJI_CATEGORIES } from './emoji-data.js';
import { EMOJI_NAMES } from './emojiNames.js';
import { searchEmoji } from './emojiSearch.js';

test('every built-in emoji has a searchable name', () => {
  for (const cat of EMOJI_CATEGORIES) for (const e of cat.emoji) assert.ok(EMOJI_NAMES[e], `${cat.id} ${e}`);
});

test('finds built-in emoji by name, shortcode, country and category', () => {
  assert.ok(searchEmoji('grinning').includes('😀'));
  assert.ok(searchEmoji(':joy:').includes('😂'));
  assert.ok(searchEmoji('face tears').includes('😂'));
  assert.ok(searchEmoji('hungary').includes('🇭🇺'));
  assert.ok(searchEmoji('food').includes('🍕'));
  assert.deepEqual(searchEmoji('  '), []);
  assert.deepEqual(searchEmoji('qqqzzz'), []);
});
