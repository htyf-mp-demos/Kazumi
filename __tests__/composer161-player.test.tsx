import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder } from 'react-native';
import { removeSourceToast } from '@/services/source-toast';

const mockCapture = jest.fn(
  async (..._args: unknown[]) => 'file:///owned/frame.png',
);
jest.mock('@/services/video-frame', () => ({
  captureVideoFrame: (...args: unknown[]) => mockCapture(...args),
}));
jest.mock('react-native-video', () => ({
  __esModule: true,
  ViewType: { TEXTURE: 0 },
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({
      seek: jest.fn(),
      getCurrentPosition: async () => 30,
    }));
    return null;
  }),
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({ CapsuleRow: () => null }));

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: (p: { children: React.ReactNode }) => p.children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  ReduceMotion: { Never: 'never' },
  runOnUI: (fn: Function) => fn,
}));
let tree: Renderer.ReactTestRenderer;
const uri = 'file:///owned/font.mp4';
let props: VideoPlayerProps;
async function render(p: Partial<VideoPlayerProps> = {}) {
  props = { ...props, ...p };
  await Renderer.act(async () => {
    if (tree) tree.update(<VideoPlayer {...props} />);
    else tree = Renderer.create(<VideoPlayer {...props} />);
  });
}
const native = () => tree.root.findByType(Video).props;
beforeEach(() => {
  jest.useFakeTimers();
  require('@htyf-mp/js-sdk').default.saveImageToAlbum = jest.fn(
    async () => true,
  );
  props = { uri, danmakuEnabled: true, fullscreen: true };
  jest
    .spyOn(PanResponder, 'create')
    .mockImplementation(config => ({ panHandlers: config as never }));
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  removeSourceToast();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const controls = () => tree.root.findByType(PlayerVideoControls).props;
async function ready() {
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '视频播放器' })[0]
      .props.onLayout({ nativeEvent: { layout: { width: 900, height: 400 } } }),
  );
}
test('buffering retains the original panel while replacement invalidates old composer commands', async () => {
  await ready();
  const original = controls();
  expect(original.composerPlayback.hasData()).toBe(false);
  await Renderer.act(async () => native().onBuffer({ isBuffering: true }));
  expect(controls().composerPlayback).toBeDefined();
  const old = controls().composerPlayback;
  await render({ uri: 'file:///new.mp4', playbackSession: 1 });
  await Renderer.act(async () => old.play());
  expect(native().paused).toBe(true);
});
