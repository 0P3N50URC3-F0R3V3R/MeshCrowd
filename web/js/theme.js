// Per-user custom theme: a curated set of CSS custom-property overrides (colors + font), built
// from the picker UI in Settings > Appearance. Deliberately NOT free-form CSS — see
// server/lib/theme.js sanitizeTheme for why (closes off url()/@import-based abuse a raw
// "paste your own CSS" box would allow). This module and the server's sanitizeTheme must stay in
// sync by hand on field names and the font-key allowlist, same split as icons.js/serverLayout.js
// already have between the browser (ESM) and server (CJS) sides.

import { withEmojiFallback } from './emojiStack.mjs';

export const FONT_STACKS = {
  default: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  mono: '"Cascadia Code", Consolas, "SF Mono", monospace',
  comic: '"Comic Sans MS", "Comic Sans", cursive',
  verdana: 'Verdana, Geneva, sans-serif',
};
export const FONT_LABELS = { default: 'Default', serif: 'Serif', mono: 'Monospace', comic: 'Comic Sans', verdana: 'Verdana' };

// Chat-text-only fonts (messages + composer; the GUI is untouched). System fonts only.
export const CHAT_FONT_STACKS = {
  ...FONT_STACKS,
  arial: 'Arial, Helvetica, sans-serif',
  tahoma: 'Tahoma, Geneva, sans-serif',
  trebuchet: '"Trebuchet MS", Helvetica, sans-serif',
  calibri: 'Calibri, Candara, "Segoe UI", sans-serif',
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};
export const CHAT_FONT_LABELS = { ...FONT_LABELS, arial: 'Arial', tahoma: 'Tahoma', trebuchet: 'Trebuchet MS', calibri: 'Calibri', times: 'Times New Roman', courier: 'Courier New' };
export const CHAT_SIZE_MIN = 12;
export const CHAT_SIZE_MAX = 28;

// `default` is the app's actual built-in value for that variable (see web/css/base.css :root) —
// used to seed a native <input type=color> when the user hasn't overridden that field (an empty
// theme value means "inherit the app default", but the color input itself needs *some* hex).
export const COLOR_FIELDS = [
  { key: 'brand', label: 'Accent Color', cssVar: '--brand', default: '#0d9488' },
  { key: 'bgRail', label: 'Server Rail', cssVar: '--bg-rail', default: '#1e1f22' },
  { key: 'bgSidebar', label: 'Sidebar', cssVar: '--bg-sidebar', default: '#2b2d31' },
  { key: 'bgPrimary', label: 'Chat Background', cssVar: '--bg-primary', default: '#313338' },
  { key: 'bgFloating', label: 'Popover / Modal', cssVar: '--bg-floating', default: '#111214' },
  { key: 'textPrimary', label: 'Primary Text', cssVar: '--text-primary', default: '#f2f3f5' },
  { key: 'textSecondary', label: 'Secondary Text', cssVar: '--text-secondary', default: '#b5bac1' },
];

export const GRADIENT_FIELDS = [
  { key: 'gradFrom', label: 'Gradient Start', default: '#0d9488' },
  { key: 'gradTo', label: 'Gradient End', default: '#1e1f22' },
];

export const SIDEBAR_GRADIENT_FIELDS = [
  { key: 'sbFrom', default: '#2b2d31' },
  { key: 'sbTo', default: '#1e1f22' },
];

export const DEFAULT_THEME = {
  brand: '', bgRail: '', bgSidebar: '', bgPrimary: '', bgFloating: '', textPrimary: '', textSecondary: '', font: 'default',
  gradFrom: '', gradTo: '', gradAngle: 135, sbFrom: '', sbTo: '', sbAngle: 180, chatFont: 'default', chatSize: 0,
};

// One-click starting points. "MeshCrowd Dark" is just DEFAULT_THEME (the app's own built-in look
// already IS Discord-dark-styled) — listed explicitly so it shows up as a selectable card instead
// of being an unlabeled implicit option.
export const PRESETS = [
  { name: 'MeshCrowd Dark', theme: { ...DEFAULT_THEME } },
  { name: 'MeshCrowd Light', theme: { brand: '#0d9488', bgRail: '#e3e5e8', bgSidebar: '#f2f3f5', bgPrimary: '#ffffff', bgFloating: '#ffffff', textPrimary: '#060607', textSecondary: '#4e5058', font: 'default' } },
  { name: 'Midnight Purple', theme: { brand: '#9b59f6', bgRail: '#15111f', bgSidebar: '#1c1730', bgPrimary: '#211c38', bgFloating: '#100d1c', textPrimary: '#f0eaff', textSecondary: '#b9a9e8', font: 'default' } },
  { name: 'Forest', theme: { brand: '#2f9e5c', bgRail: '#101a14', bgSidebar: '#16261c', bgPrimary: '#1b2e22', bgFloating: '#0c140f', textPrimary: '#e7f5ec', textSecondary: '#a3c4ae', font: 'default' } },
  { name: 'Sunset', theme: { brand: '#f2683f', bgRail: '#1f1512', bgSidebar: '#2b1c17', bgPrimary: '#33221c', bgFloating: '#180f0c', textPrimary: '#fcece5', textSecondary: '#d9ab97', font: 'default' } },
  { name: 'High Contrast', theme: { brand: '#ffcc00', bgRail: '#000000', bgSidebar: '#000000', bgPrimary: '#000000', bgFloating: '#000000', textPrimary: '#ffffff', textSecondary: '#ffffff', font: 'default' } },
  { name: 'Aurora', theme: { brand: '#34d399', bgRail: '#0b1620', bgSidebar: '#10222c', bgPrimary: '#12262f', bgFloating: '#08121a', textPrimary: '#eafff6', textSecondary: '#a6d6c7', font: 'default', gradFrom: '#0f3b3a', gradTo: '#1b2a5a', gradAngle: 135, sbFrom: '#0a2a2c', sbTo: '#0b1b33', sbAngle: 180 } },
  { name: 'Ocean Deep', theme: { brand: '#38bdf8', bgRail: '#07121f', bgSidebar: '#0c1d33', bgPrimary: '#0f2540', bgFloating: '#050d18', textPrimary: '#eaf6ff', textSecondary: '#a3c2de', font: 'default', gradFrom: '#0b3a66', gradTo: '#0f1f3d', gradAngle: 160, sbFrom: '#082a4d', sbTo: '#06121f', sbAngle: 180 } },
  { name: 'Ember', theme: { brand: '#ff7a3c', bgRail: '#1a0d0a', bgSidebar: '#2a1410', bgPrimary: '#301813', bgFloating: '#120807', textPrimary: '#fff1ea', textSecondary: '#e6baa9', font: 'default', gradFrom: '#5a1e12', gradTo: '#2a0f1f', gradAngle: 135, sbFrom: '#3d160f', sbTo: '#1a0a0a', sbAngle: 180 } },
  { name: 'Rose Dusk', theme: { brand: '#f472b6', bgRail: '#1a0f1a', bgSidebar: '#26152a', bgPrimary: '#2b1830', bgFloating: '#120912', textPrimary: '#fff0fa', textSecondary: '#dfb2d3', font: 'default', gradFrom: '#4a1d4f', gradTo: '#2a1840', gradAngle: 145, sbFrom: '#3a1640', sbTo: '#170b1d', sbAngle: 180 } },
  { name: 'Dusk Horizon', theme: { brand: '#fb923c', bgRail: '#150d1f', bgSidebar: '#1f1230', bgPrimary: '#261638', bgFloating: '#0d0715', textPrimary: '#fff3e8', textSecondary: '#e3bfa6', font: 'default', gradFrom: '#4a1f5e', gradTo: '#6b2a2a', gradAngle: 120, sbFrom: '#2d1445', sbTo: '#15091f', sbAngle: 180 } },
  { name: 'Synthwave', theme: { brand: '#ff4fd8', bgRail: '#120a22', bgSidebar: '#1b0f33', bgPrimary: '#221240', bgFloating: '#0b0618', textPrimary: '#fdeeff', textSecondary: '#cdb0ec', font: 'default', gradFrom: '#3a0f5c', gradTo: '#0f2a5c', gradAngle: 135, sbFrom: '#2a0b4a', sbTo: '#0f0a2a', sbAngle: 180 } },
  { name: 'Graphite', theme: { brand: '#94a3b8', bgRail: '#0e0f11', bgSidebar: '#17181b', bgPrimary: '#1c1d21', bgFloating: '#08090a', textPrimary: '#f1f2f4', textSecondary: '#b1b5bd', font: 'default', gradFrom: '#26282e', gradTo: '#14151a', gradAngle: 135, sbFrom: '#202228', sbTo: '#0e0f11', sbAngle: 180 } },
  { name: 'Nord Frost', theme: { brand: '#88c0d0', bgRail: '#242933', bgSidebar: '#2e3440', bgPrimary: '#3b4252', bgFloating: '#1f242d', textPrimary: '#eceff4', textSecondary: '#bcc5d6', font: 'default', gradFrom: '#3b4252', gradTo: '#2e3440', gradAngle: 135, sbFrom: '#2e3440', sbTo: '#242933', sbAngle: 180 } },
  { name: 'Matrix', theme: { brand: '#22ff88', bgRail: '#000000', bgSidebar: '#020b05', bgPrimary: '#03130a', bgFloating: '#000000', textPrimary: '#d6ffe6', textSecondary: '#7fd9a3', font: 'mono', gradFrom: '#031a0e', gradTo: '#000000', gradAngle: 160, sbFrom: '#04200f', sbTo: '#000000', sbAngle: 180 } },
  { name: 'Mint Light', theme: { brand: '#0b7d60', bgRail: '#d9efe8', bgSidebar: '#e8f6f1', bgPrimary: '#f6fffb', bgFloating: '#ffffff', textPrimary: '#07251d', textSecondary: '#3c5f55', font: 'default', gradFrom: '#e6fbf3', gradTo: '#d4eef7', gradAngle: 135, sbFrom: '#cdeee3', sbTo: '#b9dcea', sbAngle: 180 } },
  { name: 'Sky Light', theme: { brand: '#2563eb', bgRail: '#dbe6f7', bgSidebar: '#e8f0fb', bgPrimary: '#f7faff', bgFloating: '#ffffff', textPrimary: '#0a1830', textSecondary: '#44546f', font: 'default', gradFrom: '#eaf2ff', gradTo: '#e8e3fb', gradAngle: 135, sbFrom: '#cfe0fa', sbTo: '#d9d2f5', sbAngle: 180 } },
  { name: 'Parchment', theme: { brand: '#8a4f0f', bgRail: '#e6d8b8', bgSidebar: '#efe3c6', bgPrimary: '#f6edd6', bgFloating: '#fbf6e8', textPrimary: '#2b1d0e', textSecondary: '#5c4a30', font: 'serif', gradFrom: '#f6edd6', gradTo: '#eadcb8', gradAngle: 150, sbFrom: '#e2d2ac', sbTo: '#d4c294', sbAngle: 180 } },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function clamp255(v) { return Math.max(0, Math.min(255, v)); }
function darken(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp255((n >> 16) - amount);
  const g = clamp255(((n >> 8) & 0xff) - amount);
  const b = clamp255((n & 0xff) - amount);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
function relativeLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 0xff, g = (n >> 8) & 0xff, b = n & 0xff;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Builds the actual `:root{...}` override text from a validated theme object — this exact string
// is both what gets injected into the page AND what the "Copy CSS" export box shows, so sharing a
// theme with someone else really is "paste this block into Settings > Appearance > Import".
export function generateCss(theme) {
  const t = theme || DEFAULT_THEME;
  const lines = [];
  for (const { key, cssVar } of COLOR_FIELDS) {
    const v = t[key];
    if (v && HEX_RE.test(v)) lines.push(`  ${cssVar}: ${v};`);
  }
  if (t.brand && HEX_RE.test(t.brand)) {
    lines.push(`  --brand-hover: ${darken(t.brand, 20)};`);
    lines.push(`  --brand-light: ${darken(t.brand, -20)};`);
  }
  // Form fields and secondary buttons (--bg-input/--bg-active/--bg-hover) aren't themselves
  // user-pickable fields - they're derived from the chat background so a preset like "Discord
  // Light" doesn't leave every input/secondary-button stuck on base.css's hardcoded dark default
  // while everything else around it turned light. Luminance decides the direction: a light
  // background needs its surfaces darkened a step to stand out; a dark one needs them lightened.
  if (t.bgPrimary && HEX_RE.test(t.bgPrimary)) {
    const isLight = relativeLuminance(t.bgPrimary) > 0.5;
    const step = isLight ? 1 : -1;
    lines.push(`  --bg-input: ${darken(t.bgPrimary, step * 14)};`);
    lines.push(`  --bg-hover: ${darken(t.bgPrimary, step * 8)};`);
    lines.push(`  --bg-active: ${darken(t.bgPrimary, step * 22)};`);
    lines.push(`  --bg-active-hover: ${darken(t.bgPrimary, step * 30)};`);
    lines.push(`  --bg-message-hover: ${darken(t.bgPrimary, step * 6)};`);
  }
  if (t.gradFrom && HEX_RE.test(t.gradFrom) && t.gradTo && HEX_RE.test(t.gradTo)) {
    const angle = Number.isInteger(t.gradAngle) && t.gradAngle >= 0 && t.gradAngle <= 360 ? t.gradAngle : 135;
    lines.push(`  --bg-gradient: linear-gradient(${angle}deg, ${t.gradFrom}, ${t.gradTo});`);
  }
  if (t.sbFrom && HEX_RE.test(t.sbFrom) && t.sbTo && HEX_RE.test(t.sbTo)) {
    const angle = Number.isInteger(t.sbAngle) && t.sbAngle >= 0 && t.sbAngle <= 360 ? t.sbAngle : 180;
    lines.push(`  --sidebar-gradient: linear-gradient(${angle}deg, ${t.sbFrom}, ${t.sbTo});`);
  }
  if (t.font && t.font !== 'default' && FONT_STACKS[t.font]) {
    lines.push(`  --font-stack: ${FONT_STACKS[t.font]};`);
  }
  if (t.chatFont && t.chatFont !== 'default' && CHAT_FONT_STACKS[t.chatFont]) {
    lines.push(`  --chat-font-stack: ${CHAT_FONT_STACKS[t.chatFont]};`);
  }
  if (Number.isInteger(t.chatSize) && t.chatSize >= CHAT_SIZE_MIN && t.chatSize <= CHAT_SIZE_MAX) {
    lines.push(`  --chat-font-size: ${t.chatSize}px;`);
  }
  if (lines.length === 0) return '';
  return `:root {\n${lines.join('\n')}\n}`;
}

// Parses a previously-exported (or shared) CSS block back into a theme object, for the "Import
// CSS" box. Same allowlist as the server's sanitizeTheme: only the exact custom properties this
// builder itself writes are recognized — anything else in a pasted block (selectors, url(),
// @import, unrelated properties) is simply ignored, never applied.
export function parseCss(cssText) {
  const theme = { ...DEFAULT_THEME };
  const varToKey = Object.fromEntries(COLOR_FIELDS.map((f) => [f.cssVar, f.key]));
  const re = /(--[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let m;
  while ((m = re.exec(String(cssText || '')))) {
    const key = varToKey[m[1]];
    if (key) theme[key] = m[2];
  }
  const gradMatch = String(cssText || '').match(/--bg-gradient\s*:\s*linear-gradient\((\d{1,3})deg,\s*(#[0-9a-fA-F]{6}),\s*(#[0-9a-fA-F]{6})\)\s*;/);
  if (gradMatch && Number(gradMatch[1]) <= 360) {
    theme.gradAngle = Number(gradMatch[1]); theme.gradFrom = gradMatch[2]; theme.gradTo = gradMatch[3];
  }
  const sbMatch = String(cssText || '').match(/--sidebar-gradient\s*:\s*linear-gradient\((\d{1,3})deg,\s*(#[0-9a-fA-F]{6}),\s*(#[0-9a-fA-F]{6})\)\s*;/);
  if (sbMatch && Number(sbMatch[1]) <= 360) {
    theme.sbAngle = Number(sbMatch[1]); theme.sbFrom = sbMatch[2]; theme.sbTo = sbMatch[3];
  }
  const chatFontMatch = String(cssText || '').match(/--chat-font-stack\s*:\s*([^;]+);/);
  if (chatFontMatch) {
    const found = Object.entries(CHAT_FONT_STACKS).find(([, stack]) => stack === chatFontMatch[1].trim());
    if (found) theme.chatFont = found[0];
  }
  const chatSizeMatch = String(cssText || '').match(/--chat-font-size\s*:\s*(\d{1,2})px\s*;/);
  if (chatSizeMatch && Number(chatSizeMatch[1]) >= CHAT_SIZE_MIN && Number(chatSizeMatch[1]) <= CHAT_SIZE_MAX) theme.chatSize = Number(chatSizeMatch[1]);
  const fontMatch = String(cssText || '').match(/(?<!chat-)--font-stack\s*:\s*([^;]+);/);
  if (fontMatch) {
    const value = fontMatch[1].trim();
    const found = Object.entries(FONT_STACKS).find(([, stack]) => stack === value);
    if (found) theme.font = found[0];
  }
  return theme;
}

let styleEl = null;
export function applyTheme(theme) {
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'user-theme';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = withEmojiFallback(generateCss(theme));
}
