import { SourceDialogTaskController } from '@/services/source-dialog-task';
import {
  SourceDialogRoutes,
  type SourceDialogHandle,
} from '@/services/source-dialog-routes';
const cases: {
  id: string;
  events: string[];
}[] = require('../test-support/source-dialog-task/results.json');
const deferred = <T>() => {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
const pump = async () => {
  for (let i = 0; i < 24; i++) await Promise.resolve();
};
async function scenario(id: string) {
  const events: string[] = [],
    routes = new SourceDialogRoutes();
  let mounted = true,
    prior = new Set<number>();
  routes.subscribe(() => {
    const next = new Set(
      routes
        .getSnapshot()
        .filter(e => e.phase !== 'reverse' && !e.retiringTo)
        .map(e => e.id),
    );
    for (const key of prior) if (!next.has(key)) events.push('dismiss');
    prior = next;
  });
  const controller = new SourceDialogTaskController({
    show: (build, handle) => {
      if (id === 'show_failure') handle?.dismiss();
      return routes.show(build, handle);
    },
    loading: ({ message }) => {
      events.push(`loading:${message ?? 'Loading...'}`);
      return 'loading';
    },
    toast: message => {
      events.push(`toast:${message}`);
    },
    cancellationError: () => {
      events.push('cleanup-error');
    },
    context: id === 'no_context' ? undefined : () => ({}),
    isMounted: () => mounted,
  });
  controller.subscribe(() => {
    events.push(`running:${controller.isRunning}`);
  });
  if (id === 'success_loading') {
    const operation = deferred<number>();
    const run = controller.run(async task => {
      const value = await task.loading({
        message: 'work',
        action: () => operation.promise,
        onCancel: () => {
          events.push('unexpected-cleanup');
        },
      });
      events.push(`value:${value}`);
      task.withContext(() => {
        events.push('context');
      });
    });
    operation.resolve(7);
    await run;
  } else if (id === 'user_cancel_cleanup') {
    const operation = deferred<number>(),
      cleanup = deferred<void>();
    const run = controller.run(
      async task => {
        await task.loading({
          message: 'work',
          action: () => operation.promise,
          onCancel: () => {
            events.push('cleanup:start');
            return cleanup.promise.then(() => {
              events.push('cleanup:end');
            });
          },
        });
        events.push('unexpected-result');
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
    controller.cancel();
    await pump();
    events.push('waiting');
    cleanup.resolve();
    await run;
    operation.reject(Error('late'));
    await pump();
  } else if (id === 'route_cancel') {
    const operation = deferred<number>();
    const run = controller.run(
      async task => {
        await task.loading({
          action: () => operation.promise,
          onCancel: () => {
            events.push('cleanup');
          },
        });
        events.push('unexpected-result');
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
    routes.back();
    await run;
    operation.reject(Error('late'));
    await pump();
  } else if (id === 'replacement') {
    const first = deferred<number>(),
      second = deferred<number>();
    const old = controller.run(
      async task => {
        await task.wait(first.promise);
        events.push('unexpected-old');
      },
      {
        onCancelled: () => {
          events.push('unexpected-old-cancelled');
        },
      },
    );
    const next = controller.run(async task => {
      await task.wait(second.promise);
      events.push('new');
    });
    await old;
    second.resolve(2);
    await next;
    first.reject(Error('late'));
    await pump();
  } else if (id === 'dispose') {
    const operation = deferred<number>();
    const run = controller.run(
      async task => {
        await task.loading({
          action: () => operation.promise,
          onCancel: () => {
            events.push('cleanup');
          },
        });
        events.push('unexpected-result');
      },
      {
        onCancelled: () => {
          events.push('unexpected-cancelled');
        },
      },
    );
    controller.dispose();
    events.push('disposed');
    await run;
    operation.reject(Error('late'));
    await pump();
    await controller.run(async () => {
      events.push('unexpected-after-dispose');
    });
  } else if (id === 'choice_false' || id === 'choice_null') {
    let handle!: SourceDialogHandle<boolean>;
    const run = controller.run(
      async task => {
        const value = await task.show<boolean>({
          builder: h => {
            handle = h;
            events.push('choice');
            return 'choice';
          },
        });
        events.push(`choice:${value}`);
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
    handle.dismiss(id === 'choice_false' ? false : undefined);
    await run;
  } else if (id === 'no_context') {
    await controller.run(
      async task => {
        task.withContext(() => {
          events.push('unexpected-context');
        });
      },
      {
        onError: error => {
          events.push(
            String(error).includes('no widget owner')
              ? 'no-context'
              : 'wrong-error',
          );
        },
      },
    );
  } else if (id === 'unmounted_start') {
    mounted = false;
    await controller.run(async () => {
      events.push('unexpected-start');
    });
  } else if (id === 'owner_lost_after_wait') {
    const operation = deferred<number>();
    const run = controller.run(
      async task => {
        await task.wait(operation.promise);
        events.push('unexpected-result');
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
    mounted = false;
    operation.resolve(1);
    await run;
  } else if (id === 'error_modes') {
    await controller.run(
      async () => {
        throw Error('handled');
      },
      {
        onError: () => {
          events.push('handled');
        },
      },
    );
    await controller.run(
      async () => {
        throw Error('toast');
      },
      { errorMessage: 'failed' },
    );
    try {
      await controller.run(async () => {
        throw Error('rethrow');
      });
    } catch {
      events.push('rethrow');
    }
  } else if (id === 'show_failure') {
    await controller.run(
      async task => {
        await task.loading({
          action: async () => {
            events.push('unexpected-action');
            return 1;
          },
          onCancel: () => {
            events.push('cleanup');
          },
        });
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
  } else if (id === 'cleanup_failure') {
    const operation = deferred<number>();
    const run = controller.run(
      async task => {
        await task.loading({
          action: () => operation.promise,
          onCancel: () => {
            events.push('cleanup');
            throw Error('cleanup');
          },
        });
      },
      {
        onCancelled: () => {
          events.push('cancelled');
        },
      },
    );
    controller.cancel();
    await run;
    operation.reject(Error('late'));
    await pump();
  } else throw Error(`Unknown scenario ${id}`);
  await pump();
  for (const entry of routes.getSnapshot()) routes.navigationDisposed(entry.id);
  return events;
}
it.each(cases)(
  'matches unchanged original Dart task/controller event ordering: $id',
  async c => {
    expect(await scenario(c.id)).toEqual(c.events);
  },
);

it('preserves non-null false/zero/empty choices and captures barrier options without treating them as cancellation', async () => {
  const routes = new SourceDialogRoutes(),
    values: unknown[] = [],
    cancelled = jest.fn();
  const controller = new SourceDialogTaskController({
    show: routes.show.bind(routes),
    loading: () => null,
    toast: jest.fn(),
  });
  for (const value of [false, 0, '']) {
    let handle!: SourceDialogHandle<typeof value>;
    const run = controller.run(
      async task => {
        values.push(
          await task.show<typeof value>({
            clickMaskDismiss: false,
            builder: (h, mask) => {
              expect(mask).toBe(false);
              handle = h;
              return 'choice';
            },
          }),
        );
      },
      { onCancelled: cancelled },
    );
    handle.dismiss(value);
    await run;
  }
  expect(values).toEqual([false, 0, '']);
  expect(cancelled).not.toHaveBeenCalled();
  for (const entry of routes.getSnapshot()) routes.navigationDisposed(entry.id);
});
