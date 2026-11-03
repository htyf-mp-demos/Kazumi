import {
  createElement,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { SourceDialogTaskController } from '@/services/source-dialog-task';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { SourcePlaylistLoading } from '@/components/SourcePlaylistLoading';
import { showSourceMessage } from '@/services/source-toast';
import { log } from '@/services/logger';

export type SourceDialogTaskOwner<C> = Pick<
  SourceDialogTaskController<C>,
  'run' | 'cancel' | 'isRunning'
>;

/** React equivalent of KazumiDialogOwner. The mounted owner cancels its root
 * task on disposal; covering a page leaves the task alive. A stable facade also
 * survives development effect replay without reviving a disposed controller. */
export function useSourceDialogTasks<C>(context: C): SourceDialogTaskOwner<C> {
  const mounted = useRef(true),
    latest = useRef(context);
  latest.current = context;
  const current = useRef<SourceDialogTaskController<C> | undefined>(undefined);
  const listeners = useRef(new Set<() => void>());
  const facade = useMemo(() => {
    const emit = () => {
      if (mounted.current) for (const listener of listeners.current) listener();
    };
    const controller = () => {
      if (!current.current || current.current.isDisposed) {
        current.current = new SourceDialogTaskController<C>({
          show: sourceDialogRoutes.show.bind(sourceDialogRoutes),
          loading: ({ message, barrierDismissible, handle }) =>
            createElement(SourcePlaylistLoading, {
              message: message ?? 'Loading...',
              maskDismiss: barrierDismissible,
              onCancel: () => handle.dismiss(),
            }),
          toast: showSourceMessage,
          context: () => latest.current,
          isMounted: () => mounted.current,
          cancellationError: error =>
            log(
              `Kazumi Dialog Error: Task cancellation failed: ${String(error)}`,
              'warning',
            ),
        });
        current.current.subscribe(emit);
      }
      return current.current;
    };
    return {
      run: (...args: Parameters<SourceDialogTaskController<C>['run']>) =>
        mounted.current ? controller().run(...args) : Promise.resolve(),
      cancel: () => current.current?.cancel(),
      get isRunning() {
        return current.current?.isRunning ?? false;
      },
      snapshot: () => current.current?.isRunning ?? false,
      subscribe: (listener: () => void) => {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
      mount: () => {
        mounted.current = true;
        controller();
        emit();
      },
      unmount: () => {
        mounted.current = false;
        current.current?.dispose();
      },
    };
  }, []);
  useSyncExternalStore(facade.subscribe, facade.snapshot);
  useLayoutEffect(() => {
    facade.mount();
    return facade.unmount;
  }, [facade]);
  return facade;
}
