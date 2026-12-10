import { actionSheet } from '../components/bottomSheet.js';
import { icons } from '../../js/icons.js';

// Shows a desktop context menu's items as a bottom sheet; a submenu opens as the next sheet.
export async function presentMenu(items, title = '') {
  const list = items.filter((it) => it && it !== 'sep' && !it.disabled && !it.emojiRow);
  const iconOf = (it) => (it.checked ? icons.check(20) : typeof it.checked === 'boolean' ? '' : it.submenu ? icons.chevronRight(20) : it.icon ? it.icon(20) : '');
  const shown = list.map(iconOf);
  // Rows without an icon keep its width so the labels line up.
  const blank = shown.some(Boolean) ? '<svg width="20" height="20"></svg>' : '';
  const picked = await actionSheet({ title, items: list.map((it, i) => ({ id: String(i), label: it.label, sub: it.sub, danger: it.danger, icon: shown[i] || blank })) });
  if (picked === null) return;
  const item = list[Number(picked)];
  if (item.submenu) await presentMenu(item.submenu, item.label);
  else await item.onClick?.();
}
