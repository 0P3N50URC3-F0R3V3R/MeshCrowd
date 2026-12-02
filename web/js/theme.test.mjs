import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, DEFAULT_THEME, generateCss, parseCss } from './theme.js';
import { createRequire } from 'node:module';
const { sanitizeTheme } = createRequire(import.meta.url)('../../server/lib/theme.js');

function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const GRADIENT_PRESETS = PRESETS.filter((p) => p.theme.gradFrom);

test('there are gradient presets, and every preset name is unique', () => {
  assert.ok(GRADIENT_PRESETS.length >= 10);
  assert.equal(new Set(PRESETS.map((p) => p.name)).size, PRESETS.length);
});

for (const { name, theme } of GRADIENT_PRESETS) {
  test(`preset "${name}": text stays readable on every surface and gradient stop`, () => {
    const surfaces = [theme.bgRail, theme.bgSidebar, theme.bgPrimary, theme.bgFloating, theme.gradFrom, theme.gradTo, theme.sbFrom, theme.sbTo];
    for (const bg of surfaces) {
      assert.ok(contrast(theme.textPrimary, bg) >= 7, `${name}: primary text on ${bg} = ${contrast(theme.textPrimary, bg).toFixed(2)}`);
      assert.ok(contrast(theme.textSecondary, bg) >= 4.5, `${name}: secondary text on ${bg} = ${contrast(theme.textSecondary, bg).toFixed(2)}`);
    }
    assert.ok(contrast(theme.brand, theme.bgPrimary) >= 3, `${name}: accent on chat background`);
  });

  test(`preset "${name}": survives sanitize and the CSS export/import round trip`, () => {
    const clean = sanitizeTheme(theme);
    for (const k of ['brand', 'gradFrom', 'gradTo', 'gradAngle', 'sbFrom', 'sbTo', 'sbAngle', 'font']) assert.equal(clean[k], theme[k], k);
    const css = generateCss(theme);
    assert.match(css, /--bg-gradient: linear-gradient\(/);
    assert.match(css, /--sidebar-gradient: linear-gradient\(/);
    const back = parseCss(css);
    for (const k of ['gradFrom', 'gradTo', 'gradAngle', 'sbFrom', 'sbTo', 'sbAngle', 'font']) assert.equal(back[k], theme[k], k);
  });
}

test('sidebar gradient needs both colors, and the angle is validated server-side', () => {
  assert.doesNotMatch(generateCss({ ...DEFAULT_THEME, sbFrom: '#112233' }), /sidebar-gradient/);
  assert.equal(sanitizeTheme({ sbFrom: '#112233', sbTo: 'red', sbAngle: 999 }).sbTo, '');
  assert.equal(sanitizeTheme({ sbAngle: 999 }).sbAngle, 180);
  assert.equal(sanitizeTheme({ sbAngle: 45 }).sbAngle, 45);
});
