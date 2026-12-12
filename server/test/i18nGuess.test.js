'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const I18N = pathToFileURL(path.join(__dirname, '..', '..', 'web', 'js', 'i18n.js')).href;

test('a start with the language list from last time does not wait for the server', async (context) => {
  const stored = new Map();
  let listAnswers = true;
  const json = (body) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  globalThis.window = { localStorage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) } };
  Object.defineProperty(globalThis, 'navigator', { value: { languages: ['hu-HU'] }, configurable: true });
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('/lang/')) return json({ word: String(url).slice(6, 8) });
    if (!listAnswers) return new Promise(() => {});
    return json({ languages: [{ code: 'en' }, { code: 'hu' }] });
  };
  const { initI18n, currentLanguage, t } = await import(I18N);

  await initI18n(null);
  assert.equal(currentLanguage(), 'hu');

  listAnswers = false;
  // The list is asked for again later; that must not keep the test running.
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const started = Date.now();
  await initI18n(null);
  assert.ok(Date.now() - started < 500, 'waited for the language list');
  assert.deepEqual([currentLanguage(), t('word')], ['hu', 'hu']);
});
