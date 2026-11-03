import React from 'react';
import Renderer from 'react-test-renderer';
import { withTiming } from 'react-native-reanimated';
import { SourceDialogRouteSurface } from '@/components/SourceDialogRouteHost';
import {
  SourceDialogHandle,
  SourceDialogRoutes,
} from '@/services/source-dialog-routes';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (f: Function) => f,
}));
let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
afterEach(() => {
  mockReduced = false;
  jest.clearAllMocks();
});
test.each([
  [false, 120],
  [true, 0],
])(
  'custom landscape route follows Source120ms and reduced0 (%s)',
  async (reduced, duration) => {
    mockReduced = reduced;
    const routes = new SourceDialogRoutes(),
      handle = new SourceDialogHandle();
    const pending = routes.show(() => null, handle, undefined, {
      forwardMs: 120,
      reverseMs: 120,
      zeroWhenReduced: true,
    });
    const entry = routes.getSnapshot()[0];
    let tree!: Renderer.ReactTestRenderer;
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceDialogRouteSurface entry={entry} isCurrent />,
      );
    });
    expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBe(
      duration,
    );
    await Renderer.act(async () => tree.unmount());
    handle.dismiss();
    await pending;
  },
);

test('portrait native exit retains the root subtree and waitForExit until physical dismissal', async () => {
  const routes = new SourceDialogRoutes(),
    handle = new SourceDialogHandle();
  const pending = routes.show(() => null, handle, undefined, {
    forwardMs: 250,
    reverseMs: 200,
    zeroWhenReduced: true,
    nativeExit: true,
  });
  const first = routes.getSnapshot()[0];
  routes.complete(first.id, first.revision);
  let exited = false;
  const exit = routes.waitForExit(first.id).then(() => {
    exited = true;
  });
  handle.dismiss();
  const reverse = routes.getSnapshot()[0];
  routes.complete(reverse.id, reverse.revision);
  await Promise.resolve();
  expect(routes.getSnapshot()).toHaveLength(1);
  expect(exited).toBe(false);
  routes.nativeDismissed(first.id);
  await exit;
  await pending;
  expect(routes.getSnapshot()).toHaveLength(0);
  expect(exited).toBe(true);
});
test('portrait root reverse is delegated to the native owner instead of a competing shortened controller', async () => {
  const routes = new SourceDialogRoutes(),
    handle = new SourceDialogHandle();
  const pending = routes.show(() => null, handle, undefined, {
    forwardMs: 250,
    reverseMs: 200,
    nativeExit: true,
  });
  handle.dismiss();
  const reverse = routes.getSnapshot()[0];
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceDialogRouteSurface entry={reverse} isCurrent={false} />,
    );
  });
  expect(withTiming).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.unmount());
  routes.nativeDismissed(reverse.id);
  await pending;
});
