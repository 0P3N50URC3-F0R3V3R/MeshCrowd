// Hands a view's state to its replacement when the main column is rebuilt in place (a member joins, a
// channel is edited). Only a mount in the same task gets it; a later visit starts fresh.
const slots = new Map();

export function carryOver(key, value) {
  slots.set(key, value);
  setTimeout(() => { if (slots.get(key) === value) slots.delete(key); }, 0);
}

export function takeCarried(key) {
  const value = slots.get(key);
  slots.delete(key);
  return value;
}
