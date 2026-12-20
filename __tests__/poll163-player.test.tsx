import { SourcePlayerAdjustmentHud } from '@/components/SourcePlayerHuds';
import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder } from 'react-native';
jest.mock('@/components/PlayerVideoDetailsSheet', () => ({
  showPlayerVideoDetails: jest.fn(async () => {}),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
import { removeSourceToast } from '@/services/source-toast';

const mockResume = jest.fn(async () => {});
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
      resume: mockResume,
      getCurrentPosition: async () => 30,
    }));
    return null;
  }),
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: ({ hud }: { hud?: React.ReactNode }) => hud ?? null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: ({ children }: { children: React.ReactNode }) => children,
}));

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
  mockResume.mockReset();
  mockResume.mockResolvedValue(undefined);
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
const advance = async (ms: number) => {
  await Renderer.act(async () => {
    jest.advanceTimersByTime(ms);
  });
};
test('observed progress and history publish on the same one-second player timer, never each native progress frame', async () => {
  const history = jest.fn();
  await render({ onHistoryTick: history, canRecordHistory: () => true });
  await Renderer.act(async () =>
    native().onLoad({ duration: 120, naturalSize: { width: 1, height: 1 } }),
  );
  await Renderer.act(async () =>
    native().onProgress({ currentTime: 2, playableDuration: 30 }),
  );
  expect(controls().time).toBe(0);
  expect(history).not.toHaveBeenCalled();
  await advance(999);
  expect(history).not.toHaveBeenCalled();
  await advance(1);
  expect(controls().time).toBe(2);
  expect(controls().buffered).toBe(30);
  expect(history).toHaveBeenLastCalledWith(2000, 120000);
  await Renderer.act(async () => controls().onPlayPause());
  await advance(1000);
  expect(history).toHaveBeenCalledTimes(1);
});
test('seek suspends history/periodic work until native completion and restarts a full one-second deadline', async () => {
  const history = jest.fn();
  await render({ onHistoryTick: history, canRecordHistory: () => true });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await advance(500);
  await Renderer.act(async () => controls().onSeek(60));
  await advance(1800);
  expect(history).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 60, currentTime: 60 }),
  );
  await advance(999);
  expect(history).not.toHaveBeenCalled();
  await advance(1);
  expect(history).toHaveBeenLastCalledWith(60000, 120000);
});
test('completion advances only on the original tick, cancels retries and uses the item-captured auto-next setting', async () => {
  const next = jest.fn();
  await render({ onAutoNext: next, hasNext: true, nextEpisodeTitle: '第二集' });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    useSettingsStore.getState().set('autoPlayNext', false),
  );
  await Renderer.act(async () => native().onEnd());
  expect(next).not.toHaveBeenCalled();
  await advance(999);
  expect(next).not.toHaveBeenCalled();
  await advance(1);
  expect(next).toHaveBeenCalledTimes(1);
  await advance(5000);
  expect(next).toHaveBeenCalledTimes(1);
});
test('paused near-end resume seeks to zero on the tick and retains restart ownership until native acknowledgement', async () => {
  const next = jest.fn();
  await render({ onAutoNext: next, hasNext: true, startPositionMs: 116000 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 116, currentTime: 116 }),
  );
  await Renderer.act(async () => native().onEnd());
  await advance(1000);
  expect(next).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );
  expect(controls().paused).toBe(false);
  await advance(1000);
  expect(next).not.toHaveBeenCalled();
});
test('replacing the owner rejects a pending brightness read and all old completion callbacks', async () => {
  let resolve!: (v: number) => void;
  const brightness = require('expo-brightness');
  jest.spyOn(brightness, 'getBrightnessAsync').mockResolvedValue(0.4);
  const history = jest.fn(),
    next = jest.fn();
  await render({
    onHistoryTick: history,
    canRecordHistory: () => true,
    onAutoNext: next,
    hasNext: true,
  });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  jest.spyOn(brightness, 'getBrightnessAsync').mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  const old = native();
  await advance(1000);
  await render({ playbackSession: 2 });
  await Renderer.act(async () => {
    resolve(0.9);
    old.onEnd();
  });
  await advance(3000);
  expect(next).not.toHaveBeenCalled();
  expect(history).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(SourcePlayerAdjustmentHud).props.value).toBe(0.4);
});

test('near-end replay waits for the native resume command to fulfill before clearing the restart flag', async () => {
  let resume!: () => void;
  mockResume.mockImplementationOnce(
    () =>
      new Promise(done => {
        resume = done;
      }),
  );
  await render({
    startPositionMs: 116000,
    hasNext: true,
    onAutoNext: jest.fn(),
  });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 116, currentTime: 116 }),
  );
  await Renderer.act(async () => native().onEnd());
  await advance(1000);
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );
  expect(controls().paused).toBe(true);
  await Renderer.act(async () => resume());
  expect(controls().paused).toBe(false);
});
test('a rejected native resume command keeps near-end restart eligibility and never advances the episode', async () => {
  const next = jest.fn();
  mockResume.mockRejectedValueOnce(new Error('native resume rejected'));
  await render({ startPositionMs: 116000, hasNext: true, onAutoNext: next });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 116, currentTime: 116 }),
  );
  await Renderer.act(async () => native().onEnd());
  await advance(1000);
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );
  expect(controls().paused).toBe(true);
  await advance(1000);
  expect(next).not.toHaveBeenCalled();
});
test('VideoPlayer emits dataset comments as a native progress event crosses their timestamp', async () => {
  await render({
    danmaku: [
      {
        text: 'owned native tick',
        time: 2,
        type: 5,
        color: '#ffffff',
        source: 'BiliBili',
      },
    ],
  });
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '视频播放器' })[0]
      .props.onLayout({ nativeEvent: { layout: { width: 400, height: 300 } } }),
  );
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => {
    native().onProgress({ currentTime: 1 });
    native().onProgress({ currentTime: 2 });
  });
  expect(JSON.stringify(tree.toJSON())).not.toContain('owned native tick');
  await Renderer.act(async () => native().onProgress({ currentTime: 2.1 }));
  expect(JSON.stringify(tree.toJSON())).toContain('owned native tick');
});
