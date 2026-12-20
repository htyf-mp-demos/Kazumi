import type { ReactNode } from 'react';
import {
  SourceDialogHandle,
  type SourceDialogRoutes,
  type SourceDialogAnimationStyle,
} from '@/services/source-dialog-routes';

export type SourceTaskLoading = {
  message?: string | null;
  barrierDismissible: boolean;
  handle: SourceDialogHandle<void>;
};
export type SourceDialogTaskEnvironment<C> = {
  show: SourceDialogRoutes['show'];
  loading: (options: SourceTaskLoading) => ReactNode;
  toast: (message: string) => void;
  context?: () => C;
  isMounted?: () => boolean;
  cancellationError?: (error: unknown) => void;
};
export type SourceTaskRunOptions = {
  errorMessage?: string | null;
  onError?: (error: unknown, stack?: string) => void;
  onCancelled?: () => void;
};
class DialogTaskCancelled extends Error {}
type TaskOwner<C> = {
  active: () => boolean;
  changed: () => void;
  environment: SourceDialogTaskEnvironment<C>;
};
/** KazumiDialogController owns one replaceable task. User cancellation invokes
 * onCancelled after the task's awaited cleanup; replacement/disposal suppress it.
 * Consumers must await task.wait/loading/show to stop an obsolete workflow. */
export class SourceDialogTaskController<C = never> {
  private current?: SourceDialogTask<C>;
  private disposed = false;
  private listeners = new Set<() => void>();
  constructor(private environment: SourceDialogTaskEnvironment<C>) {}
  get isRunning() {
    return this.current?.isActive ?? false;
  }
  get isDisposed() {
    return this.disposed;
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private notify() {
    for (const listener of this.listeners) listener();
  }
  async run(
    action: (task: SourceDialogTask<C>) => Promise<void>,
    options: SourceTaskRunOptions = {},
  ) {
    if (this.disposed || !(this.environment.isMounted?.() ?? true)) return;
    this.cancel();
    const task: SourceDialogTask<C> = new SourceDialogTask({
      environment: this.environment,
      active: () =>
        !this.disposed &&
        this.current === task &&
        (this.environment.isMounted?.() ?? true),
      changed: () => {
        if (!this.disposed) this.notify();
      },
    });
    this.current = task;
    this.notify();
    try {
      await action(task);
    } catch (error) {
      if (error instanceof DialogTaskCancelled) {
        if (!this.disposed && this.current === task) options.onCancelled?.();
      } else if (task.isActive) {
        if (options.onError)
          options.onError(
            error,
            error instanceof Error ? error.stack : undefined,
          );
        else if (options.errorMessage != null)
          this.environment.toast(options.errorMessage);
        else throw error;
      }
    } finally {
      task.finishDialog();
      if (this.current === task) {
        this.current = undefined;
        if (!this.disposed) this.notify();
      }
    }
  }
  cancel() {
    this.current?.cancel();
  }
  /** Permanently closes this owner, cancels its request and prevents late effects. */
  dispose() {
    this.disposed = true;
    this.cancel();
    this.listeners.clear();
  }
}
/** Source task steps race cancellation while still consuming late request
 * errors. Cancellation stops waiting; the operation itself stops only through
 * the supplied onCancel callback (for example AbortController.abort). */
export class SourceDialogTask<C = never> {
  private cancelled = false;
  private cancellation: Promise<void>;
  private resolveCancellation!: () => void;
  private dialog?: { dismiss: () => void };
  private onCancel?: () => void | Promise<void>;
  private cancelCleanup?: Promise<void>;
  /** @internal Constructed by SourceDialogTaskController. */
  constructor(private owner: TaskOwner<C>) {
    this.cancellation = new Promise(resolve => {
      this.resolveCancellation = resolve;
    });
  }
  get isActive() {
    return !this.cancelled && this.owner.active();
  }
  private checkActive() {
    if (!this.isActive) throw new DialogTaskCancelled();
  }
  withContext(action: (context: C) => void) {
    this.checkActive();
    const context = this.owner.environment.context;
    if (!context) throw Error('This dialog task has no widget owner.');
    action(context());
  }
  cancel() {
    if (this.cancelled) return;
    this.cancelled = true;
    this.resolveCancellation();
    this.owner.changed();
    this.dialog?.dismiss();
    const cancel = this.onCancel;
    if (cancel) {
      const report = (error: unknown) => {
        if (this.owner.environment.cancellationError)
          this.owner.environment.cancellationError(error);
        else
          console.warn(
            `Kazumi Dialog Error: Task cancellation failed: ${String(error)}`,
          );
      };
      // Future.sync executes the cleanup immediately, then awaits its result.
      try {
        this.cancelCleanup = Promise.resolve(cancel()).catch(report);
      } catch (error) {
        this.cancelCleanup = Promise.reject(error).catch(report);
      }
    }
  }
  async wait<T>(operation: Promise<T>): Promise<T> {
    const result = await Promise.race([
      operation,
      this.cancellation.then(() => {
        throw new DialogTaskCancelled();
      }),
    ]);
    this.checkActive();
    return result;
  }
  async loading<T>({
    action,
    message,
    barrierDismissible = false,
    onCancel,
    builder,
  }: {
    action: () => Promise<T>;
    message?: string | null;
    barrierDismissible?: boolean;
    onCancel?: () => void | Promise<void>;
    builder?: (handle: SourceDialogHandle<void>) => ReactNode;
  }): Promise<T> {
    this.checkActive();
    const dialog = new SourceDialogHandle<void>();
    this.dialog = dialog;
    this.onCancel = onCancel;
    const closed = this.owner.environment.show(
      builder ??
        (() =>
          this.owner.environment.loading({
            message,
            barrierDismissible,
            handle: dialog,
          })),
      dialog,
    );
    const cancelledByRoute = () => {
      if (this.dialog === dialog) this.cancel();
    };
    void closed.then(cancelledByRoute, cancelledByRoute);
    try {
      if (!dialog.isActive) this.cancel();
      this.checkActive();
      return await this.wait(action());
    } finally {
      // A native pop can precede settlement of the route's returned Future.
      if (!dialog.isActive) this.cancel();
      this.dialog = undefined;
      this.onCancel = undefined;
      dialog.dismiss();
      await this.cancelCleanup;
      this.checkActive();
    }
  }
  async show<T extends NonNullable<unknown>>({
    builder,
    animationStyle,
    clickMaskDismiss = true,
  }: {
    animationStyle?: SourceDialogAnimationStyle;
    builder: (
      handle: SourceDialogHandle<T>,
      clickMaskDismiss: boolean,
    ) => ReactNode;
    clickMaskDismiss?: boolean;
  }): Promise<T> {
    this.checkActive();
    const dialog = new SourceDialogHandle<T>();
    this.dialog = dialog;
    try {
      const result = await this.wait(
        this.owner.environment.show(
          () => builder(dialog, clickMaskDismiss),
          dialog,
          undefined,
          animationStyle,
        ),
      );
      if (result == null) {
        this.cancel();
        throw new DialogTaskCancelled();
      }
      return result;
    } finally {
      this.dialog = undefined;
      dialog.dismiss();
    }
  }
  /** @internal Controller finally cleanup, independent of owner notifications. */
  finishDialog() {
    this.dialog?.dismiss();
  }
}
