import {
  SourceDialogRoutes,
  SourceDialogHandle,
} from '@/services/source-dialog-routes';
import {
  SourceDialogNavigation,
  type DialogNavigationState,
} from '@/services/source-dialog-navigation';
const page = { key: 'page', name: 'MainTabs' };
function harness() {
  const routes = new SourceDialogRoutes();
  let state: DialogNavigationState = { key: 'root', index: 0, routes: [page] };
  const push = jest.fn(id => {
    state = {
      ...state,
      index: state.routes.length,
      routes: [
        ...state.routes,
        { key: `dialog-${id}`, name: 'KazumiDialog', params: { dialogId: id } },
      ],
    };
  });
  const bridge = new SourceDialogNavigation(routes, {
    read: () => state,
    push,
    remove: jest.fn(),
  });
  bridge.bind();
  return {
    routes,
    bridge,
    push,
    state: () => state,
    set: (next: typeof state.routes) => {
      state = { ...state, routes: next, index: next.length - 1 };
      bridge.observe();
    },
  };
}
it('completes a replaced result without reversing, retains its content until native scene disposal and never re-pushes it', async () => {
  const h = harness(),
    handle = new SourceDialogHandle(),
    dismissed = jest.fn();
  const result = h.routes.show(
    () => 'retained local subtree',
    handle,
    dismissed,
  );
  const dispose = h.routes.navigationMounted(1);
  h.routes.complete(1, 0);
  h.bridge.beforeRemove(1, 'REPLACE');
  h.set([page, { key: 'next', name: 'PluginShop' }]);
  expect(await result).toBeUndefined();
  expect(dismissed).toHaveBeenCalledTimes(1);
  expect(handle.isActive).toBe(false);
  expect(h.routes.current).toBeUndefined();
  expect(h.routes.back()).toBe(false);
  expect(h.routes.getSnapshot()[0]).toMatchObject({
    phase: 'completed',
    revision: 0,
    retiringTo: 'next',
    content: 'retained local subtree',
  });
  let exited = false;
  void h.routes.waitForExit(1).then(() => {
    exited = true;
  });
  await Promise.resolve();
  expect(exited).toBe(false);
  h.bridge.bind();
  expect(h.push).toHaveBeenCalledTimes(1);
  dispose();
  await Promise.resolve();
  expect(exited).toBe(true);
  expect(h.routes.getSnapshot()).toEqual([]);
  h.bridge.dispose();
});
it('keeps an interrupted original entry forward animation alive until it completes without replay or reverse', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'entering', handle);
  const dispose = h.routes.navigationMounted(1);
  let presented = false;
  void h.routes.waitForPresentation(1).then(() => {
    presented = true;
  });
  h.bridge.beforeRemove(1, 'REPLACE');
  h.set([page, { key: 'next', name: 'Info' }]);
  await result;
  expect(h.routes.getSnapshot()[0]).toMatchObject({
    phase: 'forward',
    revision: 0,
    retiringTo: 'next',
  });
  expect(presented).toBe(false);
  handle.dismiss();
  h.routes.complete(1, -1);
  expect(h.routes.getSnapshot()[0].phase).toBe('forward');
  h.routes.complete(1, 0);
  await Promise.resolve();
  expect(presented).toBe(true);
  expect(h.routes.getSnapshot()[0]).toMatchObject({
    phase: 'completed',
    retiringTo: 'next',
  });
  dispose();
  h.bridge.dispose();
});
it('retargets old removal to a newer replacement and disposes it if that replacement is popped before presentation', async () => {
  const h = harness(),
    result = h.routes.show(() => 'old');
  const dispose = h.routes.navigationMounted(1);
  h.set([page, { key: 'next', name: 'Info' }]);
  await result;
  h.set([page, { key: 'newer', name: 'Search' }]);
  expect(h.routes.getSnapshot()[0].retiringTo).toBe('newer');
  h.set([page]);
  expect(h.routes.getSnapshot()).toEqual([]);
  await h.routes.waitForExit(1);
  await h.routes.waitForPresentation(1);
  dispose();
  h.bridge.dispose();
});
it('retains every mounted dialog removed by a reset under the entering replacement', async () => {
  const h = harness(),
    first = h.routes.show(() => 'first');
  const disposeFirst = h.routes.navigationMounted(1);
  const second = h.routes.show(() => 'second');
  const disposeSecond = h.routes.navigationMounted(2);
  h.bridge.beforeRemove(1, 'RESET');
  h.bridge.beforeRemove(2, 'RESET');
  h.set([{ key: 'replacement', name: 'MainTabs' }]);
  await Promise.all([first, second]);
  expect(
    h.routes.getSnapshot().map(e => [e.id, e.phase, e.retiringTo]),
  ).toEqual([
    [1, 'forward', 'replacement'],
    [2, 'forward', 'replacement'],
  ]);
  disposeFirst();
  disposeSecond();
  h.bridge.dispose();
});
it('does not close a dialog when beforeRemove is prevented, and a subsequent normal pop still reverses', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'editable', handle);
  const dispose = h.routes.navigationMounted(1);
  h.bridge.beforeRemove(1, 'REPLACE');
  h.bridge.observe(); // Authoritative state is unchanged: another listener vetoed.
  await Promise.resolve();
  expect(handle.isActive).toBe(true);
  expect(h.routes.getSnapshot()[0]).toMatchObject({
    phase: 'forward',
    revision: 0,
  });
  h.bridge.beforeRemove(1, 'POP');
  h.set([page]);
  await result;
  expect(h.routes.getSnapshot()[0]).toMatchObject({
    phase: 'reverse',
    revision: 1,
  });
  dispose();
  h.bridge.dispose();
});
it('silently completes reset removal to an existing page and never retains a never-mounted replacement', async () => {
  for (const mounted of [true, false]) {
    const h = harness(),
      result = h.routes.show(() => 'old');
    const dispose = mounted ? h.routes.navigationMounted(1) : undefined;
    h.bridge.beforeRemove(1, mounted ? 'RESET' : 'REPLACE');
    h.set(mounted ? [page] : [page, { key: 'next', name: 'Info' }]);
    await result;
    expect(h.routes.getSnapshot()).toEqual([]);
    h.bridge.bind();
    expect(h.push).toHaveBeenCalledTimes(1);
    dispose?.();
    h.bridge.dispose();
  }
});
