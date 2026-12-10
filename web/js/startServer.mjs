// Which server the "Servers" start screen opens. Sites have no channel view, so they never count.
export function pickStartServer(lastId, layout, servers) {
  const open = new Set(servers.filter((s) => s.kind !== 'site').map((s) => s.id));
  if (open.has(lastId)) return lastId;
  return layout.flatMap((e) => (e.type === 'folder' ? e.servers : [e.id])).find((id) => open.has(id)) ?? null;
}
