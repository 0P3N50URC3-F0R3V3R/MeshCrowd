// The start-up snapshot's data (see fetchAll) with this session's newer read pointers in it.
const READ_STATE = 5;

export function withReadPointers(data, pointers) {
  const rows = new Map(data[READ_STATE].state.map((r) => [`${r.scopeType}:${r.scopeId}`, r]));
  for (const [key, id] of pointers) {
    if ((rows.get(key)?.lastReadMessageId || 0) >= id) continue;
    const [scopeType, scopeId] = key.split(':');
    rows.set(key, { scopeType, scopeId: Number(scopeId), lastReadMessageId: id });
  }
  return data.map((part, i) => (i === READ_STATE ? { ...part, state: [...rows.values()] } : part));
}
