import React from 'react';
import Renderer from 'react-test-renderer';
import { SourceAdaptiveSheet } from '@/components/SourcePickerSheet';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { useSourceDialogRoute } from '@/components/SourceDialogRouteContext';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
jest.mock(
  '@gorhom/bottom-sheet',
  () => require('../test-support/source-sheet148-native-adapter.cjs').bindings,
);
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  withSpring: () => 1,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
  runOnJS: (f: Function) => f,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
const boundary = require('../test-support/source-sheet148-native-adapter.cjs');
let tree: Renderer.ReactTestRenderer;
const frames = new Map<number, FrameRequestCallback>();
let next = 0;
function Content({ close }: { close: () => void }) {
  const route = useSourceDialogRoute()!;
  return (
    <SourceAdaptiveSheet
      visible={!route.reversing}
      title="实际Modal边界"
      onClosing={close}
      onClose={close}
      onDismissed={() => sourceDialogRoutes.nativeDismissed(route.id)}
    />
  );
}
beforeEach(() => {
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(callback => {
      frames.set(++next, callback);
      return next;
    });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(id => {
    if (id != null) frames.delete(id);
  });
  boundary.reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(entry.id);
  frames.clear();
  jest.restoreAllMocks();
  boundary.reset();
});
async function frame() {
  const pending = [...frames];
  frames.clear();
  await Renderer.act(async () => {
    for (const [, callback] of pending) callback(16);
  });
}
test('a pre-present close permits actual Portal mounting,delivers dismissal only once native exists,and releases root on actual Modal onDismiss', async () => {
  const handle = new SourceDialogHandle();
  let result!: Promise<void | undefined>;
  await Renderer.act(async () => {
    result = sourceDialogRoutes.show(
      h => <Content close={() => h.dismiss()} />,
      handle,
      undefined,
      { forwardMs: 250, reverseMs: 200, nativeExit: true },
    );
    tree = Renderer.create(
      <>
        <SourceDialogRouteHost />
        <boundary.Host />
      </>,
    );
  });
  const id = sourceDialogRoutes.getSnapshot()[0].id;
  const exit = sourceDialogRoutes.waitForExit(id);
  await Renderer.act(async () => handle.dismiss());
  await frame();
  expect(boundary.getPortalCount()).toBe(1);
  expect(boundary.getNative()).toBeDefined();
  await Renderer.act(async () =>
    boundary.getNative().onAnimate(-1, 0, 900, 400),
  );
  expect(boundary.forceClose).toHaveBeenCalledTimes(1);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
  await Renderer.act(async () => boundary.getNative().onClose());
  await exit;
  await result;
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(0);
});
