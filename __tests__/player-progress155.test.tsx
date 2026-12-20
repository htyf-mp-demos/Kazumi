import React from 'react';
import Renderer from 'react-test-renderer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnUI: (f: Function) => f,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(entry.id);
});
test('progress accessibility seeks use Source Duration millisecond rounding', async () => {
  const seek = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls
        visible
        viewportWidth={400}
        time={0}
        duration={10.01}
        buffered={0}
        paused
        onSeek={seek}
        onPlayPause={() => {}}
      />,
    );
  });
  const progress = tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '播放进度' &&
      typeof n.props.onAccessibilityAction === 'function',
  )[0];
  expect(progress.props.accessible).toBe(true);
  await Renderer.act(async () =>
    progress.props.onLayout({
      nativeEvent: { layout: { width: 200, height: 16 } },
    }),
  );
  await Renderer.act(async () =>
    progress.props.onAccessibilityAction({
      nativeEvent: { actionName: 'increment' },
    }),
  );
  expect(seek).toHaveBeenCalledWith(0.501);
});

test('accessibility progress callbacks use the latest playback position and duration', async () => {
  const seek = jest.fn();
  const view = (time: number, duration: number) => (
    <PlayerVideoControls visible viewportWidth={400} time={time}
      duration={duration} buffered={0} paused onSeek={seek} onPlayPause={() => {}} />
  );
  await Renderer.act(async () => { tree = Renderer.create(view(2, 20)); });
  const change = tree.root.findAll(
    n => n.props.accessibilityLabel === '播放进度' && n.props.onAccessibilityAction,
  )[0].props.onAccessibilityAction;
  await Renderer.act(async () => tree.update(view(15, 40)));
  await Renderer.act(async () => change({ nativeEvent: { actionName: 'increment' } }));
  expect(seek).toHaveBeenCalledWith(17);
  await Renderer.act(async () => tree.update(view(39, 40)));
  await Renderer.act(async () => change({ nativeEvent: { actionName: 'increment' } }));
  expect(seek).toHaveBeenLastCalledWith(40);
});

test('a dialog retires the mouse progress preview until a new pointer move', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls visible viewportWidth={400} time={2}
        duration={20} buffered={0} paused onSeek={() => {}} onPlayPause={() => {}}
        isCurrent={() => !sourceDialogRoutes.current} />,
    );
  });
  const progress = tree.root.findAll(n =>
    n.props.accessibilityLabel === '播放进度' && n.props.onPointerMove,
  )[0];
  const hover = () => progress.props.onPointerMove({
    nativeEvent: { pointerType: 'mouse', offsetX: 100 },
  });
  const previews = () => tree.root.findAllByProps({
    testID: 'source-player-progress-preview',
  });
  await Renderer.act(async () => {
    progress.props.onLayout({ nativeEvent: { layout: { width: 200 } } });
  });
  await Renderer.act(async () => hover());
  expect(previews().length).toBeGreaterThan(0);
  await Renderer.act(async () => { void sourceDialogRoutes.show(() => null); });
  expect(previews()).toHaveLength(0);
  await Renderer.act(async () => {
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
  });
  expect(previews()).toHaveLength(0);
  await Renderer.act(async () => hover());
  expect(previews().length).toBeGreaterThan(0);
});
