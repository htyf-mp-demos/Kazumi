/** A popped modal stops covering its previous route before its reverse paint
 * finishes. Keep other pages and active modals above this player authoritative. */
export function sourcePlayerRouteCurrent(
  state: {
    index?: number;
    routes: readonly { key: string; name: string; params?: unknown }[];
  },
  key: string,
  dialogs: readonly { id: number; phase: string }[],
) {
  let index = state.index ?? state.routes.length - 1;
  while (index >= 0) {
    const route = state.routes[index];
    if (route.name !== 'KazumiDialog') return route.key === key;
    const id = (route.params as { dialogId?: number } | undefined)?.dialogId;
    if (!dialogs.some(d => d.id === id && d.phase === 'reverse')) return false;
    index--;
  }
  return false;
}
