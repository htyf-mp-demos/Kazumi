import React from 'react';
import Renderer from 'react-test-renderer';
import { SourcePlayPauseIcon } from '@/components/SourcePlayPauseIcon';
import { SourcePlayerPanelSlide } from '@/components/SourcePlayerPanelSlide';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { cubic } from '@/theme/source-motion';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnUI: (fn: Function) => fn,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: (p: { children: React.ReactNode }) => p.children,
}));
let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
});
test('actual play/pause consumer retargets from raw fraction and ignores page animation preference', async () => {
  const { withTiming } = require('react-native-reanimated');
  useSettingsStore.getState().set('playerDisableAnimations', true);
  await Renderer.act(async () => {
    tree = Renderer.create(<SourcePlayPauseIcon playing />);
  });
  expect(withTiming).not.toHaveBeenCalled();
  const value = tree.root.findAll(n => n.props.frame && n.props.value)[0].props
    .value;
  value.value = 0.25;
  await Renderer.act(async () =>
    tree.update(<SourcePlayPauseIcon playing={false} />),
  );
  expect(withTiming).toHaveBeenLastCalledWith(
    0,
    expect.objectContaining({ duration: 75, reduceMotion: 'never' }),
  );
});
test('actual panel controller reverses with remaining duration and slides the full measured own height', async () => {
  const { withTiming } = require('react-native-reanimated');
  const props = {
    visible: false,
    time: 0,
    buffered: 0,
    duration: 20,
    paused: false,
    viewportWidth: 390,
    onSeek: jest.fn(),
    onPlayPause: jest.fn(),
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...props} />);
  });
  const top = tree.root
    .findAllByType(SourcePlayerPanelSlide)
    .find(n => n.props.direction === -1 && !n.props.extent)!;
  top.props.progress.value = 0.3;
  await Renderer.act(async () =>
    tree.update(<PlayerVideoControls {...props} visible />),
  );
  expect(withTiming).toHaveBeenLastCalledWith(
    1,
    expect.objectContaining({ duration: 210, reduceMotion: 'never' }),
    expect.any(Function),
  );
  top.props.progress.value = 0.3;
  const host = top.findAll(
    n =>
      Array.isArray(n.props.style) &&
      n.props.style.some((v: unknown) =>
        Boolean(v && typeof v === 'object' && 'sample' in v),
      ),
  )[0];
  await Renderer.act(async () =>
    host.props.onLayout({
      nativeEvent: { layout: { width: 390, height: 117 } },
    }),
  );
  expect(host.props.style.at(-1).sample().transform[0].translateY).toBeCloseTo(
    -117 * (1 - cubic(0.3, 0.42, 0, 0.58, 1)),
    12,
  );
});
