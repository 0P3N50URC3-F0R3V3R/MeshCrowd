const RESTORABLE = new Set(['chat', 'forum', 'notes', 'site']);

// The phone's own "Start screen" wins; until one is picked, the profile's "Resume where I left off" applies.
export function resolveStartView(phonePref, landingView) {
  return phonePref || (landingView === 'lastLocation' ? 'last' : 'messages');
}

export function restorablePlace(stack) {
  const screen = [...stack].reverse().find((s) => RESTORABLE.has(s.name));
  if (!screen) return null;
  const { jumpToMessageId, ...params } = screen.params;
  return { name: screen.name, params };
}

export function canRestore(place, { dms, servers }) {
  if (!place || !RESTORABLE.has(place.name)) return false;
  if (place.params.kind === 'dm') return dms.some((d) => d.id === place.params.dmId);
  return servers.some((s) => s.id === place.params.serverId);
}
