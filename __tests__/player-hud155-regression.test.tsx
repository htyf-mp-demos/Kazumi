import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder } from 'react-native';
import { removeSourceToast } from '@/services/source-toast';
import * as nativeVolume from '@/services/native-volume';

const mockNativeSeek = jest.fn();
jest.mock('react-native-video', () => ({
  __esModule: true,
  ViewType: { TEXTURE: 0 },
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({ seek: mockNativeSeek }));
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
  jest.spyOn(nativeVolume, 'getNativeVolume').mockResolvedValue(1);
  jest.spyOn(nativeVolume, 'addNativeVolumeListener').mockReturnValue(() => {});
  jest
    .spyOn(PanResponder, 'create')
    .mockImplementation(config => ({ panHandlers: config as never }));
  props = { uri, danmakuEnabled: true };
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

const surface = () =>
  tree.root.findAllByProps({
    testID: 'player-gesture-surface',
  })[0];
const tapSurface = () =>
  tree.root.findAllByProps({ testID: 'player-tap-surface' })[0];
const event = (x = 200, y = 100) => ({
  nativeEvent: { locationX: x, locationY: y },
});
const drag = (dx = 20, dy = 0) => ({ dx, dy });
async function ready() {
  await render();
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '视频播放器' })[0]
      .props.onLayout({ nativeEvent: { layout: { width: 400, height: 300 } } }),
  );
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => native().onProgress({ currentTime: 30 }));
  // Source currentPosition is synchronized by the one-second item timer.
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
}
test('surface seek pauses on preview and waits for native commit completion before resuming', async () => {
  await ready();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(), drag()),
  );
  expect(native().paused).toBe(true);
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(), drag(40)),
  );
  await Renderer.act(async () => surface().props.onPanResponderRelease());
  expect(native().paused).toBe(true);
  expect(typeof native().onSeek).toBe('function');
  await Renderer.act(async () =>
    native().onSeek({
      seekTime: mockNativeSeek.mock.calls.at(-1)![0],
      currentTime: mockNativeSeek.mock.calls.at(-1)![0],
    }),
  );
  expect(native().paused).toBe(false);
});
test('long press renders the original fixed-one-decimal speed HUD', async () => {
  await ready();
  await Renderer.act(async () => tapSurface().props.onLongPress());
  expect(JSON.stringify(tree.toJSON())).toContain('2.0x');
  expect(
    tree.root.findAll(
      n => typeof n.type === 'string' && n.props.testID === 'source-speed-hud',
    ),
  ).toHaveLength(1);
});
test('vertical adjustment uses the original HUD and retains it for650ms after release', async () => {
  await ready();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(50), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(50), drag(0, -20)),
  );
  expect(
    tree.root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.testID === 'source-adjustment-hud',
    ),
  ).toHaveLength(1);
  await Renderer.act(async () => surface().props.onPanResponderRelease());
  expect(
    tree.root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.testID === 'source-adjustment-hud',
    )[0].props.accessibilityElementsHidden,
  ).toBe(false);
  await Renderer.act(async () => jest.advanceTimersByTime(649));
  expect(
    tree.root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.testID === 'source-adjustment-hud',
    )[0].props.accessibilityElementsHidden,
  ).toBe(false);
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(
    tree.root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.testID === 'source-adjustment-hud',
    )[0].props.accessibilityElementsHidden,
  ).toBe(true);
});
test('progress widgets receive the same complete interactive seek lifecycle', async () => {
  await ready();
  const controls = tree.root.findByType(PlayerVideoControls).props;
  expect(typeof controls.onSeekStart).toBe('function');
  expect(typeof controls.onSeekUpdate).toBe('function');
  expect(typeof controls.onSeekEnd).toBe('function');
  let token: number;
  await Renderer.act(async () => {
    token = controls.onSeekStart();
  });
  expect(native().paused).toBe(true);
  await Renderer.act(async () => controls.onSeekUpdate(60, token!));
  await Renderer.act(async () => controls.onSeekEnd(true, token!));
  expect(native().paused).toBe(false);
});

test('crossing the screen midpoint changes the active vertical adjustment, as in Source', async () => {
  await ready();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(50), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(50), drag(0, -20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, -30)),
  );
  const {
    SourcePlayerAdjustmentHud,
  } = require('@/components/SourcePlayerHuds');
  expect(tree.root.findByType(SourcePlayerAdjustmentHud).props.type).toBe(
    'volume',
  );
});
test('reversing a clamped volume gesture responds immediately without an overshoot dead zone', async () => {
  await ready();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(650), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, -10000)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, -9990)),
  );
  const {
    SourcePlayerAdjustmentHud,
  } = require('@/components/SourcePlayerHuds');
  expect(
    tree.root.findByType(SourcePlayerAdjustmentHud).props.value,
  ).toBeLessThan(100);
});

test('volume gestures debounce native writes for80ms and flush on release', async () => {
  const write = jest.spyOn(nativeVolume, 'setNativeVolume').mockResolvedValue();
  await ready();
  write.mockClear();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(650), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, 60)),
  );
  expect(write).not.toHaveBeenCalled();
  await Renderer.act(async () => jest.advanceTimersByTime(79));
  expect(write).not.toHaveBeenCalled();
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(write).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => surface().props.onPanResponderRelease());
  expect(write).toHaveBeenCalledTimes(2);
});

test('long-press speed is captured by PlayerItem initialization and restores the pre-hold speed', async () => {
  const onRateChange = jest.fn();
  await render({ rate: 1.25, onRateChange });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  onRateChange.mockClear();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('defaultShortcutForwardPlaySpeed', 3),
  );
  await Renderer.act(async () => tapSurface().props.onLongPress());
  expect(native().rate).toBe(2);
  expect(onRateChange).toHaveBeenLastCalledWith(2);
  await render({ rate: 1.75 });
  await Renderer.act(async () =>
    surface().props.onTouchEnd({ nativeEvent: { touches: [] } }),
  );
  expect(onRateChange).toHaveBeenLastCalledWith(1.25);
});

// The earlier bootstrap-red scenario assumed a startPosition=0 acknowledgement;
// iOS skips that no-op entirely. Retained log is not semantic proof. These tests
// cover an actual nonzero initial seek owned by the public adapter instead.
test('initial resume seek stays masked and paused until its owned native acknowledgement', async () => {
  const onLoad = jest.fn();
  await render({ startPositionMs: 30000, onLoad });
  expect(native().source.startPosition).toBeUndefined();
  expect(native().paused).toBe(true);
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => native().onReadyForDisplay());
  expect(native().paused).toBe(true);
  expect(onLoad).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(0);
  expect(mockNativeSeek).toHaveBeenLastCalledWith(30);
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 30, currentTime: 30 }),
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
  expect(native().paused).toBe(false);
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(onLoad).toHaveBeenCalledTimes(1);
});
test('direct seek retains target preview and suppresses old progress/history until completion', async () => {
  const onProgressMs = jest.fn();
  await render({ onProgressMs });
  await ready();
  onProgressMs.mockClear();
  await Renderer.act(async () =>
    tree.root.findByType(PlayerVideoControls).props.onSeek(60),
  );
  await Renderer.act(async () => native().onProgress({ currentTime: 31 }));
  expect(tree.root.findByType(PlayerVideoControls).props.time).toBe(60);
  expect(onProgressMs).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 60, currentTime: 60 }),
  );
  await Renderer.act(async () => native().onProgress({ currentTime: 61 }));
  expect(onProgressMs).toHaveBeenLastCalledWith(61000, 120000);
});
test('replacing a native player cancels its pending80ms volume write', async () => {
  const write = jest.spyOn(nativeVolume, 'setNativeVolume').mockResolvedValue();
  await ready();
  write.mockClear();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(650), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, 60)),
  );
  await render({ playbackSession: 1 });
  await Renderer.act(async () => jest.advanceTimersByTime(80));
  expect(write).not.toHaveBeenCalled();
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(650), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(650), drag(0, 60)),
  );
  await Renderer.act(async () => jest.advanceTimersByTime(80));
  expect(write).toHaveBeenCalledTimes(1);
});

test('actual PanResponder host handlers retain the horizontal axis through Grant resetting dx to zero', async () => {
  jest.mocked(PanResponder.create).mockRestore();
  await ready();
  const host = () =>
    tree.root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.testID === 'player-gesture-surface',
    )[0];
  const touch = (x: number, previous: number, stamp: number) => ({
    nativeEvent: { locationX: x, locationY: 100, touches: [{ identifier: 0 }] },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: stamp,
      touchBank: [
        {
          touchActive: true,
          startPageX: 100,
          startPageY: 100,
          startTimeStamp: 1,
          currentPageX: x,
          currentPageY: 100,
          currentTimeStamp: stamp,
          previousPageX: previous,
          previousPageY: 100,
          previousTimeStamp: stamp - 1,
        },
      ],
    },
  });
  const start = touch(100, 100, 1),
    claim = touch(140, 100, 2),
    move = touch(160, 140, 3);
  await Renderer.act(async () =>
    host().props.onStartShouldSetResponderCapture(start),
  );
  expect(host().props.onMoveShouldSetResponderCapture(claim)).toBe(true);
  await Renderer.act(async () => host().props.onResponderGrant(claim));
  expect(native().paused).toBe(true);
  await Renderer.act(async () => host().props.onResponderMove(move));
  expect(tree.root.findByType(PlayerVideoControls).props.time).toBeGreaterThan(
    30,
  );
  await Renderer.act(async () => host().props.onResponderRelease(move));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: mockNativeSeek.mock.calls.at(-1)![0] }),
  );
  expect(native().paused).toBe(false);
});
test('accepted long press survives leaving Pressability rect, locks out pans and restores on native touch end', async () => {
  jest.mocked(PanResponder.create).mockRestore();
  const onRateChange = jest.fn();
  await render({ rate: 1.25, onRateChange });
  await ready();
  await Renderer.act(async () => tapSurface().props.onLongPress());
  await Renderer.act(async () => tapSurface().props.onPressOut());
  expect(native().rate).toBe(2);
  const host = tree.root.findAll(
    n =>
      typeof n.type === 'string' && n.props.testID === 'player-gesture-surface',
  )[0];
  const moved = {
    nativeEvent: { locationX: 50, locationY: 50 },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 2,
      touchBank: [
        {
          touchActive: true,
          currentTimeStamp: 2,
          currentPageX: 500,
          previousPageX: 50,
          currentPageY: 50,
          previousPageY: 50,
        },
      ],
    },
  };
  expect(host.props.onMoveShouldSetResponderCapture(moved)).toBe(false);
  expect(native().rate).toBe(2);
  await Renderer.act(async () =>
    host.props.onTouchEnd({ nativeEvent: { touches: [] } }),
  );
  expect(onRateChange).toHaveBeenLastCalledWith(1.25);
  expect(native().rate).toBe(1.25);
});

test('a failed or replaced bootstrap cannot expose a ready item or deliver its load callback', async () => {
  const onLoad = jest.fn();
  await render({ startPositionMs: 30000, onLoad });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    native().onError({ error: { errorString: 'decoder failed' } }),
  );
  expect(onLoad).not.toHaveBeenCalled();
  expect(native().paused).toBe(true);
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  const old = native();
  await render({ playbackSession: 2, startPositionMs: 10000 });
  await Renderer.act(async () => old.onSeek({ seekTime: 30, currentTime: 30 }));
  expect(onLoad).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(0);
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 10, currentTime: 10 }),
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('editing the next-init autoplay default does not restart or mask the current initialized item', async () => {
  await ready();
  expect(native().paused).toBe(false);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('autoPlay', false),
  );
  expect(native().paused).toBe(false);
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(1);
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(native().paused).toBe(true);
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(1);
});

test('actual Pressability pending long press is destroyed with the old playback surface', async () => {
  const onRateChange = jest.fn();
  await render({ onRateChange });
  await ready();
  onRateChange.mockClear();
  const host = () =>
    tree.root.findAll(
      n =>
        typeof n.type === 'string' && n.props.testID === 'player-tap-surface',
    )[0];
  const down = {
    persist: jest.fn(),
    currentTarget: 1,
    nativeEvent: {
      pageX: 100,
      pageY: 100,
      touches: [{ pageX: 100, pageY: 100 }],
    },
  };
  await Renderer.act(async () => host().props.onResponderGrant(down));
  await Renderer.act(async () => jest.advanceTimersByTime(400));
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  onRateChange.mockClear();
  await Renderer.act(async () => jest.advanceTimersByTime(100));
  expect(onRateChange).not.toHaveBeenCalled();
  expect(native().rate).toBe(1);
});
test('a tap waiting for double-tap recognition cannot act on a replacement playback surface', async () => {
  await ready();
  await Renderer.act(async () => tapSurface().props.onPress());
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(true);
});
test('surface native host identity changes across playback init and old vertical moves cannot write new volume', async () => {
  await ready();
  const old = surface(),
    oldProps = old.props;
  await Renderer.act(async () =>
    oldProps.onPanResponderGrant(event(350), drag(0, 20)),
  );
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(surface()).not.toBe(old);
  const write = jest.spyOn(nativeVolume, 'setNativeVolume').mockResolvedValue();
  write.mockClear();
  await Renderer.act(async () =>
    oldProps.onPanResponderMove(event(350), drag(0, 60)),
  );
  await Renderer.act(async () => jest.advanceTimersByTime(80));
  expect(write).not.toHaveBeenCalled();
});

test('a rejected bootstrap command without native onError stays unready and reports its retryable initialization failure', async () => {
  const onLoad = jest.fn(),
    onError = jest.fn();
  mockNativeSeek.mockRejectedValueOnce(new Error('init seek rejected'));
  await render({ startPositionMs: 30000, onLoad, onError });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  expect(onLoad).not.toHaveBeenCalled();
  expect(onError).toHaveBeenCalledWith('init seek rejected');
  expect(native().paused).toBe(true);
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(0);
});
test('the actual accessible Pressability click activates the player surface', async () => {
  await ready();
  const host = tree.root.findAll(
    n => typeof n.type === 'string' && n.props.testID === 'player-tap-surface',
  )[0];
  expect(host.props.accessible).toBe(true);
  expect(host.props.accessibilityRole).toBe('button');
  await Renderer.act(async () =>
    host.props.onClick({
      nativeEvent: {},
      currentTarget: 1,
      target: 1,
      stopPropagation: jest.fn(),
    }),
  );
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
});
