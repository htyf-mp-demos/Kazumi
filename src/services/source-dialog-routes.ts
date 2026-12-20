import type { ReactNode } from 'react';
export const SOURCE_DIALOG_ROUTE = 'KazumiDialog';
export type SourceDialogNavigator = {
  currentDialog: () => number | undefined;
  push: (id: number) => void;
  remove: (id: number) => void;
};
export type SourceDialogPhase = 'forward' | 'completed' | 'reverse';
export type SourceDialogAnimationStyle = {
  forwardMs: number;
  reverseMs: number;
  zeroWhenReduced?: boolean;
  /** A portalled native surface reports physical dismissal before disposal. */
  nativeExit?: boolean;
};
export type SourceDialogEntry = {
  id: number;
  revision: number;
  phase: SourceDialogPhase;
  content: ReactNode;
  animationStyle?: SourceDialogAnimationStyle;
  /** Replacement presentation key. Result is complete, subtree stays mounted;
   * the existing forward animation continues without a reverse or restart. */
  retiringTo?: string;
};
type Attachment<T> = { isActive: () => boolean; dismiss: (value?: T) => void };
/** KazumiDialogHandle: single-use ownership, including dismissal before push. */
export class SourceDialogHandle<T = void> {
  private used = false;
  private dismissed = false;
  private route?: Attachment<T>;
  get isActive() {
    return !this.dismissed && (this.route?.isActive() ?? false);
  }
  dismiss(value?: T) {
    if (this.dismissed) return;
    this.dismissed = true;
    this.route?.dismiss(value);
  }
  assertUnused() {
    if (this.used) throw new Error('A dialog handle can only be used once.');
  }
  get wasDismissed() {
    return this.dismissed;
  }
  attach(route: Attachment<T>) {
    this.used = true;
    this.route = route;
  }
  finish() {
    this.dismissed = true;
    this.route = undefined;
  }
}
/** Root route state is independent of the page that called show(). Pop resolves
 * immediately; an exiting current route keeps its mounted subtree until the
 * reverse animation dismisses. Removing a covered route has no transition. */
export class SourceDialogRoutes {
  private entries: readonly SourceDialogEntry[] = [];
  private nextId = 0;
  private listeners = new Set<() => void>();
  private resolve = new Map<number, (value: unknown) => void>();
  private close = new Map<number, () => void>();
  private navigator?: SourceDialogNavigator;
  private exits = new Map<
    number,
    { promise: Promise<void>; resolve: () => void }
  >();
  private screens = new Set<number>();
  private presentations = new Map<
    number,
    { promise: Promise<void>; resolve: () => void }
  >();
  getSnapshot = () => this.entries;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  subscribeToOpen(listener: () => void) {
    let lastDialogId = this.entries.at(-1)?.id ?? 0;
    return this.subscribe(() => {
      const id = this.entries.at(-1)?.id ?? 0;
      if (id <= lastDialogId) return;
      lastDialogId = id;
      listener();
    });
  }
  private notify() {
    for (const listener of this.listeners) listener();
  }
  get current() {
    if (this.navigator) {
      const id = this.navigator.currentDialog();
      return this.entries.find(
        e => e.id === id && e.phase !== 'reverse' && !e.retiringTo,
      );
    }
    return [...this.entries]
      .reverse()
      .find(e => e.phase !== 'reverse' && !e.retiringTo);
  }
  attachNavigator(navigator: SourceDialogNavigator) {
    this.navigator = navigator;
    this.navigationChanged();
    return () => {
      if (this.navigator === navigator) {
        this.navigator = undefined;
        this.navigationChanged();
      }
    };
  }
  navigationChanged() {
    this.entries = this.entries.slice();
    this.notify();
  }
  waitForExit(id: number) {
    return this.exits.get(id)?.promise ?? Promise.resolve();
  }
  /** TransitionRoute.didPush completes when entry finishes or is cancelled.
   * Native dialog cards have zero timing, so their open cleanup must await this. */
  waitForPresentation(id: number) {
    return this.presentations.get(id)?.promise ?? Promise.resolve();
  }
  private finishPresentation(id: number) {
    this.presentations.get(id)?.resolve();
    this.presentations.delete(id);
  }
  hasNavigationScreen(id: number) {
    return this.screens.has(id);
  }
  navigationMounted(id: number) {
    this.screens.add(id);
    return () => {
      this.screens.delete(id);
      this.navigationDisposed(id);
    };
  }
  private finishExit(id: number) {
    this.exits.get(id)?.resolve();
    this.exits.delete(id);
  }
  async show<T>(
    build: (handle: SourceDialogHandle<T>) => ReactNode,
    handle = new SourceDialogHandle<T>(),
    onDismiss?: () => void | Promise<void>,
    animationStyle?: SourceDialogAnimationStyle,
  ): Promise<T | undefined> {
    handle.assertUnused();
    try {
      if (handle.wasDismissed) return undefined;
      const id = ++this.nextId;
      const result = new Promise<T | undefined>(resolve => {
        this.resolve.set(id, value => resolve(value as T | undefined));
      });
      handle.attach({
        isActive: () =>
          this.entries.some(
            e => e.id === id && e.phase !== 'reverse' && !e.retiringTo,
          ),
        dismiss: value => this.pop(id, value),
      });
      let content: ReactNode;
      try {
        content = build(handle);
      } catch {
        this.resolve.delete(id);
        return undefined;
      }
      if (!this.resolve.has(id)) return await result;
      let resolveExit!: () => void;
      const exit = new Promise<void>(resolve => {
        resolveExit = resolve;
      });
      this.exits.set(id, { promise: exit, resolve: resolveExit });
      let resolvePresentation!: () => void;
      const presentation = new Promise<void>(resolve => {
        resolvePresentation = resolve;
      });
      this.presentations.set(id, {
        promise: presentation,
        resolve: resolvePresentation,
      });
      this.entries = [
        ...this.entries,
        {
          id,
          revision: 0,
          phase: 'forward',
          content,
          ...(animationStyle ? { animationStyle } : {}),
        },
      ];
      this.notify();
      this.navigator?.push(id);
      return await result;
    } finally {
      handle.finish();
      await onDismiss?.();
    }
  }
  private pop(
    id: number,
    value: unknown,
    fromNavigator = false,
    wasCurrent?: boolean,
  ) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry) {
      const resolve = this.resolve.get(id);
      this.resolve.delete(id);
      resolve?.(value);
      return;
    }
    if (entry.phase === 'reverse' || entry.retiringTo) return;
    const current = wasCurrent ?? this.current?.id === id;
    this.entries = current
      ? this.entries.map(e =>
          e.id === id
            ? { ...e, phase: 'reverse', revision: e.revision + 1 }
            : e,
        )
      : this.entries.filter(e => e.id !== id);
    this.close.delete(id);
    this.finishPresentation(id);
    if (!current) this.finishExit(id);
    const resolve = this.resolve.get(id);
    this.resolve.delete(id);
    this.notify();
    if (!fromNavigator) this.navigator?.remove(id);
    resolve?.(value);
  }
  navigationRemoved(id: number, wasCurrent: boolean) {
    this.pop(id, undefined, true, wasCurrent);
  }
  /** Navigator complete/remove differs from pop: return the result now, keep a
   * mounted old view below an entering replacement, and never reverse it.
   * Without an entering replacement (or a first mounted frame), remove now. */
  navigationRetired(id: number, replacementKey?: string) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry || entry.phase === 'reverse' || entry.retiringTo) return;
    const retain = replacementKey && this.hasNavigationScreen(id);
    this.entries = retain
      ? this.entries.map(e =>
          e.id === id ? { ...e, retiringTo: replacementKey } : e,
        )
      : this.entries.filter(e => e.id !== id);
    this.close.delete(id);
    const resolve = this.resolve.get(id);
    this.resolve.delete(id);
    if (!retain) {
      this.finishPresentation(id);
      this.finishExit(id);
    }
    this.notify();
    resolve?.(undefined);
  }
  /** A newer replacement inherits all pending silent removals. If its target
   * is popped instead, Source can silently dispose those older routes at once. */
  navigationRetarget(id: number, replacementKey?: string) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry?.retiringTo) return;
    this.entries = replacementKey
      ? this.entries.map(e =>
          e.id === id ? { ...e, retiringTo: replacementKey } : e,
        )
      : this.entries.filter(e => e.id !== id);
    if (!replacementKey) {
      this.finishPresentation(id);
      this.finishExit(id);
    }
    this.notify();
  }
  navigationDisposed(id: number) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry) return;
    if (entry.retiringTo) this.navigationRetarget(id);
    else if (entry.phase === 'reverse')
      this.complete(
        id,
        entry.revision,
        Boolean(entry.animationStyle?.nativeExit),
      );
    else this.pop(id, undefined, true, false);
  }
  complete(id: number, revision: number, nativeExitComplete = false) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry || entry.revision !== revision || entry.phase === 'completed')
      return;
    if (
      entry.phase === 'reverse' &&
      entry.animationStyle?.nativeExit &&
      !nativeExitComplete
    )
      return;
    this.entries =
      entry.phase === 'reverse'
        ? this.entries.filter(e => e.id !== id)
        : this.entries.map(e =>
            e.id === id ? { ...e, phase: 'completed' } : e,
          );
    if (entry.phase === 'reverse') this.finishExit(id);
    this.finishPresentation(id);
    this.notify();
  }
  /** Native onDismiss owns this exact route, including pan-down dismissal. */
  nativeDismissed(id: number) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry) return;
    if (entry.phase !== 'reverse') this.pop(id, undefined);
    const reverse = this.entries.find(e => e.id === id);
    if (reverse?.phase === 'reverse') this.complete(id, reverse.revision, true);
  }
  setClose(id: number, close: () => void) {
    this.close.set(id, close);
    return () => {
      if (this.close.get(id) === close) this.close.delete(id);
    };
  }
  /** PopScope remains in the mounted dialog's callback (e.g. saving import). */
  back() {
    const route = this.current;
    if (!route) return false;
    const close = this.close.get(route.id);
    if (close) close();
    else this.pop(route.id, undefined);
    return true;
  }
}
export const sourceDialogRoutes = new SourceDialogRoutes();
