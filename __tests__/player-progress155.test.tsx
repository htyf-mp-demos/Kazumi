import React from 'react';
import Renderer from 'react-test-renderer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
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
