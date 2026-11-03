import {
  SourceDialogRoutes,
  SourceDialogHandle,
} from '@/services/source-dialog-routes';
import {
  SourceDialogNavigation,
  type DialogNavigationState,
} from '@/services/source-dialog-navigation';
import { createSourceDialogNavigationPort } from '@/navigation/source-dialog-port';
jest.mock('@react-navigation/native', () =>
  require('../test-support/source-navigation-stack/router-actions.cjs'),
);
function harness(ready = true) {
  const routes = new SourceDialogRoutes();
  let state: DialogNavigationState | undefined = ready
    ? { key: 'root', index: 0, routes: [{ key: 'page', name: 'MainTabs' }] }
    : undefined;
  const push = jest.fn(id => {
    state = {
      ...state!,
      routes: [
        ...state!.routes,
        { key: `dialog-${id}`, name: 'KazumiDialog', params: { dialogId: id } },
      ],
      index: state!.routes.length,
    };
  });
  const remove = jest.fn(id => {
    const next = state!.routes.filter(
      r => (r.params as { dialogId?: number } | undefined)?.dialogId !== id,
    );
    state = {
      ...state!,
      routes: next,
      index: Math.min(state!.index, next.length - 1),
    };
  });
  const bridge = new SourceDialogNavigation(routes, {
    read: () => state,
    push,
    remove,
  });
  bridge.bind();
  return {
    routes,
    bridge,
    push,
    remove,
    state: () => state!,
    set: (next: DialogNavigationState) => {
      state = next;
      bridge.observe();
    },
  };
}
it('queues before readiness, pushes once after bind and cancels an unseen dialog without a stray native route', async () => {
  const h = harness(false),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'queued', handle);
  expect(h.push).not.toHaveBeenCalled();
  handle.dismiss();
  await result;
  h.set({ key: 'root', index: 0, routes: [{ key: 'page', name: 'MainTabs' }] });
  h.bridge.bind();
  expect(h.push).not.toHaveBeenCalled();
  expect(h.routes.getSnapshot()).toEqual([]);
  h.bridge.dispose();
});
it('pushes and drains a ready dialog once even when readiness and parent effects both bind', async () => {
  const h = harness(false),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'dialog', handle);
  h.set({ key: 'root', index: 0, routes: [{ key: 'page', name: 'MainTabs' }] });
  h.bridge.bind();
  h.bridge.bind();
  expect(h.push).toHaveBeenCalledTimes(1);
  expect(h.routes.current?.id).toBe(1);
  handle.dismiss();
  await result;
  h.bridge.observe();
  h.bridge.dispose();
});
it('keeps dialog state below a new page, leaves its Back alone, then restores the dialog on page return', async () => {
  const h = harness(),
    handle = new SourceDialogHandle<string>();
  const result = h.routes.show(() => 'retained input', handle);
  h.bridge.observe();
  const unmount = h.routes.navigationMounted(1);
  const modalState = h.state();
  h.set({
    ...modalState,
    index: 2,
    routes: [...modalState.routes, { key: 'next', name: 'PluginShop' }],
  });
  expect(h.routes.current).toBeUndefined();
  expect(h.routes.back()).toBe(false);
  expect(handle.isActive).toBe(true);
  expect(h.routes.getSnapshot()[0].content).toBe('retained input');
  h.set(modalState);
  expect(h.routes.current?.id).toBe(1);
  handle.dismiss('closed');
  expect(await result).toBe('closed');
  expect(h.routes.getSnapshot()[0].phase).toBe('reverse');
  expect(h.state().routes.map(r => r.name)).toEqual(['MainTabs']);
  h.routes.complete(1, 1);
  unmount();
  h.bridge.dispose();
});
it('removes a dialog covered by a page immediately without reversing or removing that page', async () => {
  const h = harness(),
    handle = new SourceDialogHandle<string>();
  const result = h.routes.show(() => 'covered', handle);
  h.bridge.observe();
  const unmount = h.routes.navigationMounted(1);
  h.set({
    ...h.state(),
    index: 2,
    routes: [...h.state().routes, { key: 'next', name: 'PluginShop' }],
  });
  handle.dismiss('removed');
  expect(await result).toBe('removed');
  expect(h.routes.getSnapshot()).toEqual([]);
  expect(h.state().routes.map(r => r.name)).toEqual(['MainTabs', 'PluginShop']);
  await h.routes.waitForExit(1);
  unmount();
  h.bridge.dispose();
});
it('resolves native pop before reverse exit, gates busy Back, and never re-pushes an exiting screen on rebind', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'saving import', handle);
  h.bridge.observe();
  const unmount = h.routes.navigationMounted(1);
  let saving = true;
  h.routes.setClose(1, () => {
    if (!saving) handle.dismiss();
  });
  expect(h.routes.back()).toBe(true);
  expect(handle.isActive).toBe(true);
  saving = false;
  expect(h.routes.back()).toBe(true);
  await result;
  h.bridge.observe();
  h.bridge.bind();
  expect(h.push).toHaveBeenCalledTimes(1);
  expect(h.routes.getSnapshot()[0].phase).toBe('reverse');
  let exited = false;
  void h.routes.waitForExit(1).then(() => {
    exited = true;
  });
  await Promise.resolve();
  expect(exited).toBe(false);
  h.routes.complete(1, 1);
  await Promise.resolve();
  expect(exited).toBe(true);
  unmount();
  h.bridge.dispose();
});
it('defers external removal completion until native state actually changes and cleans up a never-mounted screen', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'not painted', handle);
  h.bridge.observe();
  h.bridge.beforeRemove(1);
  expect(handle.isActive).toBe(true);
  h.set({ key: 'root', index: 0, routes: [{ key: 'page', name: 'MainTabs' }] });
  await result;
  expect(h.routes.getSnapshot()).toEqual([]);
  expect(handle.isActive).toBe(false);
  h.bridge.dispose();
});
it('resolves a native push/pop completed before screen listeners or the rendered state observer exist', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'first frame not mounted', handle);
  h.set({ key: 'root', index: 0, routes: [{ key: 'page', name: 'MainTabs' }] });
  await result;
  expect(handle.isActive).toBe(false);
  expect(h.routes.getSnapshot()).toEqual([]);
  expect(h.push).toHaveBeenCalledTimes(1);
  h.bridge.dispose();
});
it('disposes root-owned async state when its navigator screen is removed and ignores stale completion', async () => {
  const h = harness(),
    handle = new SourceDialogHandle();
  const result = h.routes.show(() => 'root owned', handle);
  const unmount = h.routes.navigationMounted(1);
  unmount();
  await result;
  h.routes.complete(1, 0);
  expect(h.routes.getSnapshot()).toEqual([]);
  h.bridge.dispose();
});
it('emits the root actions consumed by the actual installed StackRouter for push, pop, covered removal and missing IDs', () => {
  const cases = require('../test-support/source-navigation-stack/router-cases.json');
  for (const c of cases) {
    const dispatch = jest.fn(action => {
      const command = typeof action === 'function' ? action(c.before) : action;
      expect(command).toEqual(c.action);
    });
    const port = createSourceDialogNavigationPort({
      isReady: () => true,
      getRootState: () => c.before,
      dispatch,
    });
    expect(port.read()).toEqual(c.before);
    if (c.operation === 'push') port.push(c.dialogId);
    else port.remove(c.dialogId);
    expect(dispatch).toHaveBeenCalledTimes(1);
  }
});

it.each(['dismiss', 'external immediate', 'external observed'])(
  'native-owned exit has an authoritative endpoint before first viewport mount (%s)',
  async mode => {
    const h = harness(),
      handle = new SourceDialogHandle();
    const result = h.routes.show(
      () => 'unmounted native owner',
      handle,
      undefined,
      { forwardMs: 250, reverseMs: 200, nativeExit: true },
    );
    const exit = h.routes.waitForExit(1);
    if (mode === 'dismiss') {
      handle.dismiss();
      h.bridge.observe();
    } else {
      if (mode === 'external observed') {
        h.bridge.observe();
        h.bridge.beforeRemove(1);
      }
      h.set({
        key: 'root',
        index: 0,
        routes: [{ key: 'page', name: 'MainTabs' }],
      });
    }
    await result;
    expect(h.routes.hasNavigationScreen(1)).toBe(false);
    expect(h.routes.getSnapshot()).toEqual([]);
    await exit;
    h.bridge.dispose();
  },
);
