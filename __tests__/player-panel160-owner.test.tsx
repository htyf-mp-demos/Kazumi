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
const mockPosition = jest.fn(async () => 30);
jest.mock('react-native-video', () => ({
  __esModule: true,
  ViewType: { TEXTURE: 0 },
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({
      seek: jest.fn(),
      getCurrentPosition: mockPosition,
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
const surface = () =>
  tree.root.findAllByProps({ testID: 'player-gesture-surface' })[0].props;
const tap = () =>
  tree.root.findAllByProps({ testID: 'player-tap-surface' })[0].props;
async function ready() {
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '视频播放器' })[0]
      .props.onLayout({ nativeEvent: { layout: { width: 900, height: 400 } } }),
  );
}
test('locking removes seeking and speed/double-tap commands while retaining immediate single-tap visibility', async () => {
  await ready();
  expect(typeof controls().onToggleLock).toBe('function');
  await Renderer.act(async () => controls().onToggleLock());
  expect(controls().locked).toBe(true);
  expect(
    surface().onMoveShouldSetPanResponderCapture(
      { nativeEvent: { locationX: 200, locationY: 100 } },
      { dx: 40, dy: 0 },
    ),
  ).toBe(false);
  await Renderer.act(async () => {
    surface().onTouchStart({ nativeEvent: { pageX: 140, pageY: 150 } });
    tap().onLongPress();
  });
  expect(native().rate).toBe(1);
  expect(native().paused).toBe(false);
  await Renderer.act(async () => tap().onPress());
  expect(controls().visible).toBe(false);
  await Renderer.act(async () => tap().onPress());
  expect(controls().visible).toBe(true);
  expect(native().paused).toBe(false);
});
test('fullscreen changes and new init unlock, and obsolete lock callbacks cannot lock the new item', async () => {
  await ready();
  await Renderer.act(async () => controls().onToggleLock());
  await render({ fullscreen: false });
  expect(controls().locked).toBe(false);
  await Renderer.act(async () => controls().onToggleLock());
  const old = controls();
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(controls().locked).toBe(false);
  await Renderer.act(async () => old.onToggleLock());
  expect(controls().locked).toBe(false);
});
test('skip default is captured before load, explicit player edits persist0, and an old dialog cannot write a replacement', async () => {
  await render();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('buttonSkipTime', 40),
  );
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(controls().skipSeconds).toBe(80);
  await Renderer.act(async () => controls().onSkipSecondsChange(0));
  expect(controls().skipSeconds).toBe(0);
  expect(useSettingsStore.getState().settings.buttonSkipTime).toBe(0);
  const old = controls();
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => old.onSkipSecondsChange(99));
  expect(controls().skipSeconds).toBe(0);
  expect(useSettingsStore.getState().settings.buttonSkipTime).toBe(0);
});
test('direct mobile capture saves a real-frame URI without pausing or hiding the panel', async () => {
  const sdk = require('@htyf-mp/js-sdk').default,
    save = jest.spyOn(sdk, 'saveImageToAlbum').mockResolvedValue(true);
  await ready();
  expect(typeof controls().onCapture).toBe('function');
  await Renderer.act(async () => controls().onCapture());
  expect(mockCapture).toHaveBeenCalledWith(uri, 30, undefined);
  expect(save).toHaveBeenCalledWith('file:///owned/frame.png');
  expect(native().paused).toBe(false);
  expect(controls().visible).toBe(true);
});
test('page animation preference is captured once and supplied to every original HUD and controls', async () => {
  await render({ disableAnimations: true });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  const {
    SourcePlayerSeekHud,
    SourcePlayerSpeedHud,
    SourcePlayerAdjustmentHud,
  } = require('@/components/SourcePlayerHuds');
  for (const hud of [
    SourcePlayerSeekHud,
    SourcePlayerSpeedHud,
    SourcePlayerAdjustmentHud,
  ])
    expect(tree.root.findByType(hud).props.disableAnimations).toBe(true);
  await render({ disableAnimations: false });
  expect(controls().disableAnimations).toBe(true);
});
test('native PiP status updates belong to the concrete player and opening PiP is not fake success', async () => {
  const changed = jest.fn();
  await render({ onPictureInPictureChange: changed });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  const old = native();
  expect(changed).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    old.onPictureInPictureStatusChanged({ isActive: true }),
  );
  expect(changed).toHaveBeenLastCalledWith(true);
  await render({ uri: 'file:///next.mp4', playbackSession: 1 });
  await Renderer.act(async () =>
    old.onPictureInPictureStatusChanged({ isActive: false }),
  );
  expect(changed).toHaveBeenCalledTimes(1);
});
test('a long press ending while panel is locked follows the original guarded end callback', async () => {
  const changed = jest.fn();
  await render({ onRateChange: changed, rate: 1.25 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  changed.mockClear();
  await Renderer.act(async () => {
    surface().onTouchStart({ nativeEvent: { pageX: 140, pageY: 150 } });
    tap().onLongPress();
  });
  const heldRate = changed.mock.calls.at(-1)![0];
  await Renderer.act(async () => controls().onToggleLock());
  await Renderer.act(async () =>
    surface().onTouchEnd({ nativeEvent: { touches: [] } }),
  );
  expect(changed).toHaveBeenCalledTimes(1);
  expect(controls().rate).toBe(heldRate);
  await Renderer.act(async () => controls().onToggleLock());
  await Renderer.act(async () =>
    surface().onTouchEnd({ nativeEvent: { touches: [] } }),
  );
  expect(changed).toHaveBeenLastCalledWith(1.25);
});
test('SDK save false preserves the original missing-error result instead of inventing a native message', async () => {
  require('@htyf-mp/js-sdk').default.saveImageToAlbum.mockResolvedValue(false);
  await ready();
  await Renderer.act(async () => controls().onCapture());
  expect(
    require('@/services/source-toast').useSourceToast.getState().current
      ?.message,
  ).toBe('截图保存失败：null');
});

test('cancels capture before exporting when playback changes during the native position lookup', async () => {
  const sdk = require('@htyf-mp/js-sdk').default;
  const save = jest.mocked(sdk.saveImageToAlbum);
  await ready();
  mockCapture.mockClear();
  save.mockClear();
  let settle!: (position: number) => void;
  mockPosition.mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
  let pending!: Promise<void>;
  await Renderer.act(async () => { pending = controls().onCapture(); });
  await render({ uri: 'file:///replacement.mp4', playbackSession: 2 });
  await Renderer.act(async () => { settle(30); await pending; });
  expect(mockCapture).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

test('uses the last playback sample if the host never answers the screenshot position lookup', async () => {
  await ready();
  mockCapture.mockClear();
  mockPosition.mockImplementationOnce(() => new Promise(() => {}));
  await Renderer.act(async () =>
    native().onProgress({ currentTime: 12.34, playableDuration: 30 }),
  );

  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = controls().onCapture();
    await jest.advanceTimersByTimeAsync(250);
    await pending;
  });
  expect(mockCapture).toHaveBeenCalledWith(uri, 12.34, undefined);
});

test('player controls lose interaction ownership while another route covers playback', async () => {
  let pageCurrent = true;
  await ready();
  await render({ isPageCurrent: () => pageCurrent });
  const ownsControls = controls().isCurrent;
  expect(ownsControls()).toBe(true);
  pageCurrent = false;
  expect(ownsControls()).toBe(false);
  expect(native().paused).toBe(false);
  pageCurrent = true;
  expect(ownsControls()).toBe(true);
});

test('fast-forward accumulates unpainted targets and ignores the previous episode', async () => {
  await ready();
  const old = controls();
  await Renderer.act(async () => {
    old.onSeek(7.25);
    old.onSkipSecondsChange(30);
    old.onSkipForward();
    old.onSkipForward();
  });
  expect(controls().time).toBe(67.25);
  await Renderer.act(async () => {
    old.onSkipForward();
    old.onSkipForward();
  });
  expect(controls().time).toBe(120);
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => old.onSkipForward());
  expect(controls().time).toBe(0);
});
