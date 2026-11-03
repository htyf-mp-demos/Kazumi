import {
  SOURCE_DIALOG_ROUTE,
  type SourceDialogRoutes,
  type SourceDialogNavigator,
} from '@/services/source-dialog-routes';
export type DialogNavigationRoute = {
  key: string;
  name: string;
  params?: unknown;
};
export type DialogNavigationState = {
  key: string;
  index: number;
  routes: readonly DialogNavigationRoute[];
};
export type DialogNavigationPort = {
  read: () => DialogNavigationState | undefined;
  push: (id: number) => void;
  remove: (id: number) => void;
};
export function sourceDialogId(
  route: { name: string; params?: unknown } | undefined,
) {
  if (
    route?.name !== SOURCE_DIALOG_ROUTE ||
    !route.params ||
    typeof route.params !== 'object' ||
    !('dialogId' in route.params)
  )
    return undefined;
  return typeof route.params.dialogId === 'number'
    ? route.params.dialogId
    : undefined;
}
/** Navigation commands use the existing root stack; delayed readiness and
 * dismissal before a pushed route's first frame cannot leave a stray screen. */
export class SourceDialogNavigation implements SourceDialogNavigator {
  private detach?: () => void;
  private pushed = new Set<number>();
  private last?: DialogNavigationState;
  private removals = new Map<number, string>();
  constructor(
    private routes: SourceDialogRoutes,
    private port: DialogNavigationPort,
  ) {}
  currentDialog = () => {
    const state = this.port.read();
    return state ? sourceDialogId(state.routes[state.index]) : undefined;
  };
  bind() {
    if (!this.detach) this.detach = this.routes.attachNavigator(this);
    this.observe();
    for (const entry of this.routes.getSnapshot()) {
      if (entry.phase === 'reverse' || entry.retiringTo) {
        if (!this.routes.hasNavigationScreen(entry.id))
          this.routes.navigationDisposed(entry.id);
      } else this.push(entry.id);
    }
  }
  dispose() {
    this.detach?.();
    this.detach = undefined;
    this.pushed.clear();
    this.last = undefined;
    this.removals.clear();
  }
  push = (id: number) => {
    const state = this.port.read();
    if (
      !state ||
      this.pushed.has(id) ||
      state.routes.some(r => sourceDialogId(r) === id)
    )
      return;
    this.pushed.add(id);
    this.port.push(id);
    this.observe();
  };
  remove = (id: number) => {
    if (this.port.read()?.routes.some(r => sourceDialogId(r) === id)) {
      this.port.remove(id);
      this.observe();
    }
  };
  beforeRemove(id: number, actionType = 'POP') {
    // beforeRemove can be vetoed by another listener. Record intent only;
    // completion starts after the authoritative root state actually removes it.
    this.removals.set(id, actionType);
  }
  observe() {
    const state = this.port.read();
    if (!state) return;
    const ids = state.routes.flatMap(r => {
      const id = sourceDialogId(r);
      return id === undefined ? [] : [id];
    });
    if (this.last) {
      const oldCurrent = sourceDialogId(this.last.routes[this.last.index]);
      const focused = state.routes[state.index];
      const replacement = this.last.routes.some(r => r.key === focused?.key)
        ? undefined
        : focused?.key;
      for (const route of this.last.routes) {
        const id = sourceDialogId(route);
        if (id !== undefined && !ids.includes(id)) {
          this.pushed.delete(id);
          const action = this.removals.get(id);
          if (
            replacement ||
            (action &&
              !['POP', 'GO_BACK', 'POP_TO', 'POP_TO_TOP'].includes(action))
          )
            this.routes.navigationRetired(id, replacement);
          else this.routes.navigationRemoved(id, oldCurrent === id);
        }
      }
      for (const entry of this.routes.getSnapshot()) {
        if (
          entry.retiringTo &&
          !state.routes.some(r => r.key === entry.retiringTo)
        )
          this.routes.navigationRetarget(entry.id, replacement);
      }
      if (
        this.last.index !== state.index ||
        this.last.routes.length !== state.routes.length ||
        this.last.routes.some((r, i) => r.key !== state.routes[i]?.key)
      )
        this.removals.clear();
    }
    for (const entry of this.routes.getSnapshot()) {
      if (
        entry.phase === 'reverse' &&
        !ids.includes(entry.id) &&
        !this.routes.hasNavigationScreen(entry.id)
      )
        this.routes.navigationDisposed(entry.id);
    }
    const changed =
      this.last?.routes[this.last.index]?.key !==
      state.routes[state.index]?.key;
    this.last = state;
    if (changed) this.routes.navigationChanged();
    for (const id of ids) {
      if (!this.routes.getSnapshot().some(e => e.id === id))
        this.port.remove(id);
    }
    for (const entry of this.routes.getSnapshot()) {
      if (
        entry.phase !== 'reverse' &&
        !entry.retiringTo &&
        !ids.includes(entry.id) &&
        !this.pushed.has(entry.id)
      )
        this.push(entry.id);
    }
  }
}
