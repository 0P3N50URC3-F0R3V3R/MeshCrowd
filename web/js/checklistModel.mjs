// Pure checklist helpers shared by the desktop and mobile UIs (no DOM, so they run under node --test).

// 'edit' = creator or edit helper, 'check' = tick-only helper, null = view only.
export function checklistLevel(cl, meId) {
  if (!cl) return null;
  if (cl.creatorId === meId) return 'edit';
  return (cl.editors || []).find((e) => e.userId === meId)?.level || null;
}

export function checklistProgress(cl) {
  const total = cl.items.length;
  return { done: cl.items.filter((i) => i.checked).length, total };
}

export const CHECKLIST_ORDERS = ['uncheckedFirst', 'uncheckedLast', 'manual'];
export const DEFAULT_CHECKLIST_ORDER = 'uncheckedFirst';

// Display order of a card's items: checked ones sink or rise (stable, so the hand order is kept inside each group);
// 'manual' shows the stored order untouched.
export function displayItems(items, order = DEFAULT_CHECKLIST_ORDER) {
  if (order === 'manual' || !CHECKLIST_ORDERS.includes(order)) return items;
  const unchecked = items.filter((i) => !i.checked);
  const checked = items.filter((i) => i.checked);
  return order === 'uncheckedLast' ? [...checked, ...unchecked] : [...unchecked, ...checked];
}

// Swap rows[i] with its neighbour; returns a new array (unchanged when the move would leave the list).
export function moveRow(rows, i, dir) {
  const j = i + dir;
  if (i < 0 || i >= rows.length || j < 0 || j >= rows.length) return rows;
  const out = rows.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// What "Copy text" puts on the clipboard: a checklist or poll goes whole, title first.
export function messageAsText(message) {
  const { content, checklist, poll } = message;
  const rows = checklist ? checklist.items.map((i) => `[${i.checked ? 'x' : ' '}] ${i.label}`)
    : poll ? poll.options.map((o) => `- ${o.label} (${o.voterIds.length})`) : [];
  return [content, ...rows].filter(Boolean).join('\n');
}
