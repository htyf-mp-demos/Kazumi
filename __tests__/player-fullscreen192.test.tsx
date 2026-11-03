import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder, View } from 'react-native';
import { SourceVideoPageLayout } from '@/components/SourceVideoPageLayout';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { removeSourceToast } from '@/services/source-toast';
import * as network from '@/services/native-network';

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
const uri = 'https://fixture.test/video.m3u8';
const onProgressMs = jest.fn();
function Harness({ session = 7 }: { session?: number }) {
  const [fullscreen, setFullscreen] = React.useState(false);
  return (
    <SafeAreaInsetsContext.Provider
      value={{ top: 0, bottom: 0, left: 0, right: 0 }}
    >
      <SourceVideoPageLayout
        fullscreen={fullscreen}
        disableAnimations
        tabs={<View />}
        renderPlayer={layout => (
          <VideoPlayer
            uri={uri}
            playbackSession={session}
            fullscreen={fullscreen}
            fillsWindow={layout.fillsWindow}
            onProgressMs={onProgressMs}
            onFullscreen={() => setFullscreen(value => !value)}
          />
        )}
      />
    </SafeAreaInsetsContext.Provider>
  );
}
const native = () => tree.root.findByType(Video);
const controls = () => tree.root.findByType(PlayerVideoControls).props;
beforeEach(() => {
  jest.useFakeTimers();
  onProgressMs.mockClear();
  useSettingsStore.getState().reset();
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  jest
    .spyOn(PanResponder, 'create')
    .mockImplementation(config => ({ panHandlers: config as never }));
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  removeSourceToast();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('fullscreen and orientation changes retain the same loaded player and its paused state', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Harness />);
  });
  const before = native();
  await Renderer.act(async () => before.props.onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    before.props.onProgress({
      currentTime: 42.5,
      playableDuration: 90,
      seekableDuration: 120,
    }),
  );
  expect(onProgressMs).toHaveBeenCalledWith(42500, 120000);
  await Renderer.act(async () => controls().onPlayPause());
  expect(controls().paused).toBe(true);
  await Renderer.act(async () => controls().onFullscreen());
  expect(native()).toBe(before);
  expect(controls().paused).toBe(true);
  expect(native().props.source.uri).toBe(uri);
  await Renderer.act(async () => {
    jest
      .mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    tree.update(<Harness />);
  });
  expect(native()).toBe(before);
  expect(controls().paused).toBe(true);
  await Renderer.act(async () => controls().onFullscreen());
  await Renderer.act(async () => {
    jest
      .mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    tree.update(<Harness />);
  });
  expect(native()).toBe(before);
  expect(controls().paused).toBe(true);
  await Renderer.act(async () =>
    native().props.onProgress({
      currentTime: 43,
      playableDuration: 90,
      seekableDuration: 120,
    }),
  );
  expect(onProgressMs).toHaveBeenLastCalledWith(43000, 120000);
});

test('changing memory policy keeps the current native source and applies the new buffer on the next item', async () => {
  useSettingsStore.setState({
    settings: { ...useSettingsStore.getState().settings, lowMemoryPolicy: 'never' },
  });
  await Renderer.act(async () => { tree = Renderer.create(<Harness />); });
  const before = native();
  await Renderer.act(async () => before.props.onLoad({ duration: 120 }));
  const source = before.props.source;
  expect(source.bufferConfig.maxBufferMs).toBe(50000);
  await Renderer.act(async () => {
    useSettingsStore.setState({
      settings: { ...useSettingsStore.getState().settings, lowMemoryPolicy: 'always' },
    });
  });
  expect(native()).toBe(before);
  expect(native().props.source).toBe(source);
  expect(native().props.preferredForwardBufferDuration).toBe(5);
  await Renderer.act(async () => { tree.update(<Harness session={8} />); });
  expect(native().props.source).not.toBe(source);
  expect(native().props.source.bufferConfig.maxBufferMs).toBe(5000);
});

test('automatic network changes do not replace the current native media source', async () => {
  let networkChanged!: Parameters<typeof network.addNativeNetworkListener>[0];
  jest.spyOn(network, 'getNativeNetworkState').mockResolvedValue({
    type: 'wifi', isConnected: true, isInternetReachable: true,
  });
  jest.spyOn(network, 'addNativeNetworkListener').mockImplementation(listener => {
    networkChanged = listener;
    return () => {};
  });
  useSettingsStore.setState({
    settings: { ...useSettingsStore.getState().settings, lowMemoryPolicy: 'auto' },
  });
  await Renderer.act(async () => { tree = Renderer.create(<Harness />); });
  const before = native(), source = before.props.source;
  await Renderer.act(async () => networkChanged({
    type: 'cellular', isConnected: true, isInternetReachable: true,
  }));
  expect(native()).toBe(before);
  expect(native().props.source).toBe(source);
  expect(native().props.preferredForwardBufferDuration).toBe(5);
});

test.each([false, true])(
  'inactive does not pause; background respects playback setting: %s',
  async backgroundPlayback => {
    const listeners: Array<(state: string) => void> = [];
    jest
      .spyOn(require('react-native').AppState, 'addEventListener')
      .mockImplementation((...args: unknown[]) => {
        const listener = args[1];
        if (typeof listener === 'function') {
          listeners.push(state => listener(state));
        }
        return { remove: jest.fn() };
      });
    useSettingsStore.setState({
      settings: {
        ...useSettingsStore.getState().settings,
        autoPlay: true,
        backgroundPlayback,
      },
    });
    await Renderer.act(async () => {
      tree = Renderer.create(<Harness />);
    });
    await Renderer.act(async () => native().props.onLoad({ duration: 120 }));
    expect(native().props.paused).toBe(false);
    expect(native().props.playWhenInactive).toBe(true);
    await Renderer.act(async () => listeners.forEach(fn => fn('inactive')));
    expect(native().props.paused).toBe(false);
    await Renderer.act(async () => listeners.forEach(fn => fn('background')));
    expect(native().props.paused).toBe(!backgroundPlayback);
    await Renderer.act(async () => listeners.forEach(fn => fn('active')));
    expect(native().props.paused).toBe(!backgroundPlayback);
  },
);
