import {
  SourceDialogHandle,
  SourceDialogRoutes,
} from '@/services/source-dialog-routes';
it('resolves pop before reverse disposal and ignores a stale forward completion', async () => {
  const routes = new SourceDialogRoutes(),
    handle = new SourceDialogHandle<string>();
  const result = routes.show(() => 'mounted dialog', handle);
  const first = routes.getSnapshot()[0];
  expect(handle.isActive).toBe(true);
  handle.dismiss('selected');
  expect(await result).toBe('selected');
  expect(handle.isActive).toBe(false);
  expect(routes.current).toBeUndefined();
  expect(routes.getSnapshot()[0]).toMatchObject({
    content: 'mounted dialog',
    phase: 'reverse',
    revision: 1,
  });
  routes.complete(first.id, first.revision);
  expect(routes.getSnapshot()).toHaveLength(1);
  routes.complete(first.id, 1);
  expect(routes.getSnapshot()).toEqual([]);
});
it('honors dismissal before show and forbids reusing an attached handle', async () => {
  const routes = new SourceDialogRoutes(),
    cancelled = new SourceDialogHandle();
  const builder = jest.fn(),
    dismissed = jest.fn();
  cancelled.dismiss();
  expect(await routes.show(builder, cancelled, dismissed)).toBeUndefined();
  expect(builder).not.toHaveBeenCalled();
  expect(dismissed).toHaveBeenCalledTimes(1);
  const handle = new SourceDialogHandle();
  const result = routes.show(() => 'dialog', handle);
  handle.dismiss();
  await result;
  await expect(routes.show(() => 'reuse', handle)).rejects.toThrow(
    'only be used once',
  );
});
it('honors dismissal during construction without mounting a stray route', async () => {
  const routes = new SourceDialogRoutes();
  expect(
    await routes.show<string>(handle => {
      handle.dismiss('early');
      return 'unused';
    }),
  ).toBe('early');
  expect(routes.getSnapshot()).toEqual([]);
});
it('removes a covered route without reversing the current route', async () => {
  const routes = new SourceDialogRoutes(),
    first = new SourceDialogHandle<string>(),
    second = new SourceDialogHandle<string>();
  const firstResult = routes.show(() => 'first', first),
    secondResult = routes.show(() => 'second', second);
  first.dismiss('removed');
  expect(await firstResult).toBe('removed');
  expect(routes.getSnapshot().map(e => e.content)).toEqual(['second']);
  expect(second.isActive).toBe(true);
  second.dismiss('popped');
  expect(await secondResult).toBe('popped');
  expect(routes.getSnapshot()[0].phase).toBe('reverse');
});
it('keeps Back owned by the current route and respects its mounted PopScope callback', async () => {
  const routes = new SourceDialogRoutes(),
    handle = new SourceDialogHandle();
  const result = routes.show(() => 'import', handle);
  let saving = true;
  routes.setClose(routes.current!.id, () => {
    if (!saving) handle.dismiss();
  });
  expect(routes.back()).toBe(true);
  expect(handle.isActive).toBe(true);
  saving = false;
  expect(routes.back()).toBe(true);
  await result;
  expect(routes.back()).toBe(false);
});
it('allows Back before the first mounted frame and keeps stable snapshots for ignored completions', async () => {
  const routes = new SourceDialogRoutes(),
    listener = jest.fn();
  const unsubscribe = routes.subscribe(listener);
  const result = routes.show(() => 'first frame pending');
  const snapshot = routes.getSnapshot();
  routes.complete(999, 1);
  expect(routes.getSnapshot()).toBe(snapshot);
  expect(routes.back()).toBe(true);
  await result;
  expect(routes.getSnapshot()[0].phase).toBe('reverse');
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
  routes.complete(routes.getSnapshot()[0].id, 1);
  expect(listener).toHaveBeenCalledTimes(2);
});
it('awaits onDismiss before delivering the result while retaining the exiting subtree', async () => {
  const routes = new SourceDialogRoutes(),
    handle = new SourceDialogHandle<string>();
  let finish!: () => void;
  const dismissed = jest.fn(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
      }),
  );
  let delivered = false;
  const result = routes
    .show(() => 'still mounted', handle, dismissed)
    .then(value => {
      delivered = true;
      return value;
    });
  handle.dismiss('result');
  await Promise.resolve();
  expect(dismissed).toHaveBeenCalledTimes(1);
  expect(delivered).toBe(false);
  expect(routes.getSnapshot()[0].content).toBe('still mounted');
  finish();
  expect(await result).toBe('result');
});
it('cleans up an unsuccessful builder and still runs dismissal exactly once', async () => {
  const routes = new SourceDialogRoutes(),
    onDismiss = jest.fn();
  expect(
    await routes.show(
      () => {
        throw new Error('build failure');
      },
      new SourceDialogHandle(),
      onDismiss,
    ),
  ).toBeUndefined();
  expect(routes.getSnapshot()).toEqual([]);
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(routes.back()).toBe(false);
});
