import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder, Platform } from 'react-native';
import { removeSourceToast } from '@/services/source-toast';
import * as nativeVolume from '@/services/native-volume';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';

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
const holdSurface = () => {
  surface().props.onTouchStart({ nativeEvent: { pageX: 140, pageY: 150 } });
  tapSurface().props.onLongPress();
};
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
test('disabled adjustment still recognizes a vertical drag without changing playback or showing a HUD', async () => {
  useSettingsStore.getState().set('brightnessVolumeGesture', false);
  await ready();
  const handlers = () => surface().props;
  const { SourcePlayerAdjustmentHud } = require('@/components/SourcePlayerHuds');
  const paused = native().paused;
  handlers().onStartShouldSetPanResponderCapture(event());
  expect(handlers().onMoveShouldSetPanResponderCapture(event(), drag(4, 27))).toBe(true);

  await Renderer.act(async () => {
    handlers().onPanResponderGrant(event(), drag(0, 0));
    handlers().onPanResponderMove(event(), drag(4, 27));
    handlers().onPanResponderRelease();
  });
  expect(tree.root.findByType(SourcePlayerAdjustmentHud).props.visible).toBe(false);
  expect(native().paused).toBe(paused);
});

test('seek follows the touch-down bounds and skips the first delta on re-entry', async () => {
  await ready();
  const { SourcePlayerSeekHud } = require('@/components/SourcePlayerHuds');
  const handlers = () => surface().props;
  const hud = () => tree.root.findByType(SourcePlayerSeekHud).props;
  handlers().onStartShouldSetPanResponderCapture(event(10));
  expect(handlers().onMoveShouldSetPanResponderCapture(event(50), drag(40))).toBe(false);

  handlers().onStartShouldSetPanResponderCapture(event(50));
  expect(handlers().onMoveShouldSetPanResponderCapture(event(10), drag(-40))).toBe(true);
  await Renderer.act(async () => handlers().onPanResponderGrant(event(10), drag(0)));
  await Renderer.act(async () => handlers().onPanResponderMove(event(9), drag(-1)));
  expect(hud()).toMatchObject({ visible: true, cancelPending: true, current: 30000 });

  await Renderer.act(async () => handlers().onPanResponderMove(event(40), drag(30)));
  expect(hud()).toMatchObject({ visible: true, cancelPending: false, current: 30000 });
  await Renderer.act(async () => handlers().onPanResponderMove(event(60), drag(50)));
  expect(hud().current).toBeGreaterThan(30000);
  await Renderer.act(async () => handlers().onPanResponderTerminate());
  expect(hud().visible).toBe(false);
});
test('a drag can start on the inclusive top-left corner of the Source gesture region', async () => {
  await ready();
  const handlers = () => surface().props;
  handlers().onStartShouldSetPanResponderCapture(event(16, 25));
  expect(handlers().onMoveShouldSetPanResponderCapture(event(40, 25), drag(24))).toBe(true);
  await Renderer.act(async () => handlers().onPanResponderGrant(event(40, 25), drag(0)));
  expect(native().paused).toBe(true);
  await Renderer.act(async () => handlers().onPanResponderTerminate());
  expect(native().paused).toBe(false);
});
test('releasing an edge-cancelled seek restores the preview without a native seek', async () => {
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => handlers().onPanResponderGrant(event(100), drag(0.1)));
  await Renderer.act(async () => handlers().onPanResponderMove(event(200), drag(100)));
  expect(controls().time).toBeGreaterThan(30);
  await Renderer.act(async () => handlers().onPanResponderMove(event(399), drag(299)));
  await Renderer.act(async () => handlers().onPanResponderRelease());
  expect(mockNativeSeek).not.toHaveBeenCalled();
  expect(controls().time).toBe(30);
  expect(native().paused).toBe(false);
});
test('touch cancellation restores the seek before any late responder release', async () => {
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => handlers().onPanResponderGrant(event(100), drag()));
  await Renderer.act(async () => handlers().onPanResponderMove(event(200), drag(100)));
  expect(controls().time).toBeGreaterThan(30);
  await Renderer.act(async () => {
    handlers().onTouchCancel();
    handlers().onPanResponderMove(event(220), drag(120));
    handlers().onPanResponderRelease();
  });
  expect(mockNativeSeek).not.toHaveBeenCalled();
  expect(controls().time).toBe(30);
  expect(native().paused).toBe(false);
});
test('locking the panel cancels an active seek before a late drag release', async () => {
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => handlers().onPanResponderGrant(event(100), drag()));
  await Renderer.act(async () => handlers().onPanResponderMove(event(200), drag(100)));
  expect(controls().time).toBeGreaterThan(30);

  await Renderer.act(async () => controls().onToggleLock());
  expect(controls()).toMatchObject({ locked: true, time: 30, paused: false });
  await Renderer.act(async () => handlers().onPanResponderRelease());
  expect(mockNativeSeek).not.toHaveBeenCalled();
});

test('rotating the viewport cancels a seek measured in the old orientation', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, fontScale: 1, scale: 1 });
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => {
    handlers().onPanResponderGrant(event(100), drag());
    handlers().onPanResponderMove(event(200), drag(100));
  });
  expect(controls().time).toBeGreaterThan(30);
  dimensions.mockReturnValue({ width: 800, height: 400, fontScale: 1, scale: 1 });
  await render();
  await Renderer.act(async () => {
    handlers().onPanResponderGrant(event(100), drag());
    handlers().onPanResponderRelease();
  });
  expect(controls()).toMatchObject({ time: 30, paused: false });
  expect(mockNativeSeek).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(event(100));
    expect(handlers().onMoveShouldSetPanResponderCapture(event(100), drag(30))).toBe(true);
    handlers().onPanResponderGrant(event(100), drag());
  });
  expect(controls().paused).toBe(true);
});

test('rotating cancels temporary speed and a late touch end cannot restore it twice', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, fontScale: 1, scale: 1 });
  const onRateChange = jest.fn();
  await render({ rate: 1.25, onRateChange });
  await ready();
  onRateChange.mockClear();
  await Renderer.act(async () => holdSurface());
  expect(native().rate).toBe(2);
  dimensions.mockReturnValue({ width: 800, height: 400, fontScale: 1, scale: 1 });
  await render();
  expect(native().rate).toBe(1.25);
  await Renderer.act(async () =>
    surface().props.onTouchEnd({ nativeEvent: { touches: [] } }),
  );
  expect(onRateChange.mock.calls).toEqual([[2], [1.25]]);
});

test('long press renders the original fixed-one-decimal speed HUD', async () => {
  await ready();
  await Renderer.act(async () => holdSurface());
  expect(JSON.stringify(tree.toJSON())).toContain('2.0x');
  expect(
    tree.root.findAll(
      n => typeof n.type === 'string' && n.props.testID === 'source-speed-hud',
    ),
  ).toHaveLength(1);
});

test('a queued pan grant cannot interrupt an accepted speed hold', async () => {
  await ready();
  const handlers = () => surface().props;
  const start = event(140, 150);
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(start);
    expect(handlers().onMoveShouldSetPanResponderCapture(start, drag(30))).toBe(true);
    holdSurface();
  });
  expect(native().rate).toBe(2);
  await Renderer.act(async () => handlers().onPanResponderGrant(start, drag(30)));
  expect(native().rate).toBe(2);
  expect(native().paused).toBe(false);
  await Renderer.act(async () => {
    handlers().onTouchEnd({ nativeEvent: { touches: [] } });
    handlers().onPanResponderGrant(start, drag(30));
  });
  expect(native().rate).toBe(1);
  expect(native().paused).toBe(false);
});
test.each(['onPanResponderRelease', 'onTouchCancel', 'onPointerCancel'])(
  'vertical adjustment retains the original HUD for 650ms after %s',
  async endEvent => {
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
    await Renderer.act(async () => surface().props[endEvent]());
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
  },
);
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
test('the midpoint in the inset Flutter gesture coordinates belongs to volume', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, fontScale: 1, scale: 1 });
  await ready();
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(215), drag(0, 20)),
  );
  const { SourcePlayerAdjustmentHud } = require('@/components/SourcePlayerHuds');
  const hud = () => tree.root.findByType(SourcePlayerAdjustmentHud).props.type;
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(215), drag(0, -20)),
  );
  expect(hud()).toBe('brightness');
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(216), drag(0, -30)),
  );
  expect(hud()).toBe('volume');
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
  await Renderer.act(async () => holdSurface());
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
  await Renderer.act(async () => holdSurface());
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

test('responder termination during a held speed restores the previous rate once', async () => {
  const onRateChange = jest.fn();
  await render({ rate: 1.25, onRateChange });
  await ready();
  await Renderer.act(async () => holdSurface());
  expect(native().rate).toBe(2);
  onRateChange.mockClear();
  await Renderer.act(async () =>
    surface().props.onPanResponderTerminate(),
  );
  await Renderer.act(async () => {
    surface().props.onPanResponderTerminate();
    surface().props.onTouchCancel();
  });
  expect(native().rate).toBe(1.25);
  expect(onRateChange.mock.calls).toEqual([[1.25]]);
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
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
});

test.each([
  { distance: 100, interval: 40, doubleTap: true },
  { distance: 101, interval: 40, doubleTap: false },
  { distance: 20, interval: 39, doubleTap: false },
])('recognizes the Flutter double tap limits %#', async ({
  distance, interval, doubleTap,
}) => {
  await ready();
  const paused = native().paused;
  const tap = (x: number) => {
    surface().props.onTouchStart({ nativeEvent: { pageX: x, pageY: 150 } });
    tapSurface().props.onPress();
  };
  await Renderer.act(async () => tap(100));
  await Renderer.act(async () => jest.advanceTimersByTime(interval));
  await Renderer.act(async () => tap(100 + distance));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(doubleTap);
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(native().paused).toBe(doubleTap ? !paused : paused);
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(true);
});

test.each([true, false])('retains a qualifying second down across the double-tap deadline (release %s)', async release => {
  await ready();
  const tap = () => tapSurface().props;
  const down = () => surface().props.onTouchStart({ nativeEvent: { pageX: 140, pageY: 150 } });
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  const paused = native().paused;
  await Renderer.act(async () => {
    down();
    tap().onPress();
    jest.advanceTimersByTime(295);
    down();
    jest.advanceTimersByTime(25);
  });
  expect(controls().visible).toBe(true);
  await Renderer.act(async () => {
    tap().onPressOut();
    if (release) tap().onPress();
    jest.advanceTimersByTime(1);
  });
  expect(native().paused).toBe(release ? !paused : paused);
  expect(controls().visible).toBe(release);
});

test('native cancellation rejects a late second press and still resolves the first tap', async () => {
  await ready();
  const paused = native().paused;
  const touch = { nativeEvent: { pageX: 140, pageY: 150 } };
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch);
    tapSurface().props.onPress();
    jest.advanceTimersByTime(100);
    surface().props.onTouchStart(touch);
    surface().props.onTouchCancel();
    tapSurface().props.onPress();
    jest.advanceTimersByTime(300);
  });
  expect(native().paused).toBe(paused);
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
});

test.each([18, 19])('uses the Flutter per-touch movement limit at %i points', async distance => {
  await ready();
  const paused = native().paused;
  const move = (x: number) => ({ nativeEvent: { pageX: x, pageY: 150 } });
  await Renderer.act(async () => {
    surface().props.onTouchStart(move(140));
    tapSurface().props.onPress();
    jest.advanceTimersByTime(100);
    surface().props.onTouchStart(move(140));
    surface().props.onTouchMove(move(140 + distance));
    surface().props.onTouchMove(move(140));
    tapSurface().props.onPressOut();
    tapSurface().props.onPress();
    jest.advanceTimersByTime(300);
  });
  expect(native().paused).toBe(distance === 18 ? !paused : paused);
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(distance === 18);
});

test('a drag cancels a pending tap so the next tap cannot toggle playback', async () => {
  await ready();
  const paused = native().paused;
  await Renderer.act(async () => tapSurface().props.onPress());
  await Renderer.act(async () => {
    surface().props.onPanResponderGrant(event(50), drag(0, 20));
    surface().props.onPanResponderRelease();
  });
  await Renderer.act(async () => tapSurface().props.onPress());
  expect(native().paused).toBe(paused);
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
});

test('locking the panel cancels an earlier tap without hiding the unlock control', async () => {
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => tapSurface().props.onPress());
  await Renderer.act(async () => controls().onToggleLock());
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(controls()).toMatchObject({ locked: true, visible: true });
});

test('a pan negotiated before locking cannot start after unlocking', async () => {
  await ready();
  const handlers = () => surface().props;
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  const start = event(200, 100);
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(start);
    expect(handlers().onMoveShouldSetPanResponderCapture(start, drag(30))).toBe(true);
  });
  await Renderer.act(async () => controls().onToggleLock());
  await Renderer.act(async () => controls().onToggleLock());
  await Renderer.act(async () => handlers().onPanResponderGrant(start, drag(30)));
  expect(native().paused).toBe(false);
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(start);
    handlers().onMoveShouldSetPanResponderCapture(start, drag(30));
    handlers().onPanResponderGrant(start, drag(30));
  });
  expect(native().paused).toBe(true);
});

test('a long press queued before locking cannot start after unlocking', async () => {
  await ready();
  const touch = { nativeEvent: { pageX: 140, pageY: 150 } };
  await Renderer.act(async () => surface().props.onTouchStart(touch));
  const queued = tapSurface().props.onLongPress;
  const toggle = () => tree.root.findByType(PlayerVideoControls).props.onToggleLock();
  await Renderer.act(async () => toggle());
  await Renderer.act(async () => toggle());
  await Renderer.act(async () => queued());
  expect(native().rate).toBe(1);
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch);
    tapSurface().props.onLongPress();
  });
  expect(native().rate).toBe(2);
});

test('external iOS volume shows the HUD for one second after the most recent event', async () => {
  let listener!: Parameters<typeof nativeVolume.addNativeVolumeListener>[0];
  jest.mocked(nativeVolume.addNativeVolumeListener).mockImplementation(callback => {
    listener = callback;
    return () => {};
  });
  await ready();
  const hud = () => tree.root.findAllByProps({ testID: 'source-adjustment-hud' })
    .find(node => typeof node.type === 'string')!;
  expect(hud().props.accessibilityElementsHidden).toBe(true);

  await Renderer.act(async () => listener(0.27));
  expect(hud().props.accessibilityElementsHidden).toBe(false);
  await Renderer.act(async () => jest.advanceTimersByTime(700));
  await Renderer.act(async () => listener(0.76));
  await Renderer.act(async () => jest.advanceTimersByTime(999));
  expect(hud().props.accessibilityElementsHidden).toBe(false);
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(hud().props.accessibilityElementsHidden).toBe(true);
});

test('Android external volume updates do not open the in-player HUD', async () => {
  const original = Platform.OS;
  let listener!: Parameters<typeof nativeVolume.addNativeVolumeListener>[0];
  jest.mocked(nativeVolume.addNativeVolumeListener).mockImplementation(callback => {
    listener = callback;
    return () => {};
  });
  try {
    Platform.OS = 'android';
    await ready();
    await Renderer.act(async () => listener(0.22));
    const hud = tree.root.findAllByProps({ testID: 'source-adjustment-hud' })
      .find(node => typeof node.type === 'string')!;
    expect(hud.props.accessibilityElementsHidden).toBe(true);
  } finally {
    Platform.OS = original;
  }
});

test('external volume replaces brightness instead of revealing it again when volume expires', async () => {
  let listener!: Parameters<typeof nativeVolume.addNativeVolumeListener>[0];
  jest.mocked(nativeVolume.addNativeVolumeListener).mockImplementation(callback => {
    listener = callback;
    return () => {};
  });
  await ready();
  const { SourcePlayerAdjustmentHud } = require('@/components/SourcePlayerHuds');
  const hud = () => tree.root.findByType(SourcePlayerAdjustmentHud).props;
  await Renderer.act(async () =>
    surface().props.onPanResponderGrant(event(50), drag(0, 20)),
  );
  await Renderer.act(async () =>
    surface().props.onPanResponderMove(event(50), drag(0, -20)),
  );
  expect(hud()).toMatchObject({ visible: true, type: 'brightness' });

  await Renderer.act(async () => listener(0.27));
  expect(hud()).toMatchObject({ visible: true, type: 'volume' });
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(hud().visible).toBe(false);
});

test('a pending single tap cannot hide controls while the player panel is held', async () => {
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => { tapSurface().props.onPress(); });
  await Renderer.act(async () => { controls().onMenuVisibleChange(true); });
  await Renderer.act(async () => { jest.advanceTimersByTime(300); });
  expect(controls().visible).toBe(true);
  await Renderer.act(async () => { controls().onMenuVisibleChange(false); });
  await Renderer.act(async () => { tapSurface().props.onPress(); });
  await Renderer.act(async () => { jest.advanceTimersByTime(300); });
  expect(controls().visible).toBe(false);
});

test.each([false, true])('a pending tap cannot hide the HUD after a short hold (tap during hold: %s)', async duringHold => {
  useSettingsStore.getState().set('playerControllerLayerDisappearTime', 3000);
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  if (!duringHold) await Renderer.act(async () => tapSurface().props.onPress());
  await Renderer.act(async () => controls().onMenuVisibleChange(true));
  if (duringHold) await Renderer.act(async () => tapSurface().props.onPress());
  await Renderer.act(async () => controls().onMenuVisibleChange(false));
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(controls().visible).toBe(true);
  await Renderer.act(async () => jest.advanceTimersByTime(2700));
  expect(controls().visible).toBe(false);
});

test('pausing playback does not restart the current HUD hide deadline', async () => {
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => { jest.advanceTimersByTime(2800); });
  expect(controls().visible).toBe(true);
  await Renderer.act(async () => { controls().onPlayPause(); });
  expect(native().paused).toBe(true);
  await Renderer.act(async () => { jest.advanceTimersByTime(200); });
  expect(controls().visible).toBe(false);
});

test('playback completion leaves a hidden HUD hidden until the next tap', async () => {
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => { jest.advanceTimersByTime(4000); });
  expect(controls().visible).toBe(false);
  await Renderer.act(async () => { native().onEnd(); });
  expect(native().paused).toBe(true);
  expect(controls().visible).toBe(false);
  await Renderer.act(async () => { tapSurface().props.onPress(); });
  await Renderer.act(async () => { jest.advanceTimersByTime(300); });
  expect(controls().visible).toBe(true);
});

test('a pending surface tap cannot toggle the HUD while another route covers the player', async () => {
  let current = true;
  props = { ...props, isPageCurrent: () => current };
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => { tapSurface().props.onPress(); });
  current = false;
  await Renderer.act(async () => { jest.advanceTimersByTime(300); });
  expect(controls().visible).toBe(true);
  current = true;
  await Renderer.act(async () => { tapSurface().props.onPress(); });
  await Renderer.act(async () => { jest.advanceTimersByTime(300); });
  expect(controls().visible).toBe(false);
});

test('covering playback rejects new drags and cancels an in-flight seek on release', async () => {
  let current = true;
  props = { ...props, isPageCurrent: () => current };
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  await Renderer.act(async () => {
    handlers().onPanResponderGrant(event(100), drag(20));
    handlers().onPanResponderMove(event(180), drag(100));
  });
  expect(native().paused).toBe(true);
  current = false;
  await Renderer.act(async () => { handlers().onPanResponderRelease(); });
  expect(native().paused).toBe(false);
  expect(mockNativeSeek).not.toHaveBeenCalled();
  expect(handlers().onMoveShouldSetPanResponderCapture(event(), drag(40))).toBe(false);
});

test('a transient root dialog cancels the surface seek before the old release', async () => {
  await ready();
  mockNativeSeek.mockClear();
  const handlers = () => surface().props;
  await Renderer.act(async () => {
    handlers().onPanResponderGrant(event(100), drag(20));
    handlers().onPanResponderMove(event(180), drag(100));
  });
  expect(native().paused).toBe(true);
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => null);
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
  });
  expect(native().paused).toBe(false);
  await Renderer.act(async () => handlers().onPanResponderRelease());
  expect(mockNativeSeek).not.toHaveBeenCalled();
});

test('a touch interrupted by a transient dialog cannot toggle the HUD on late release', async () => {
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  const touch = { nativeEvent: { pageX: 140, pageY: 150 } };
  await Renderer.act(async () => surface().props.onTouchStart(touch));
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => null);
    sourceDialogRoutes.nativeDismissed(sourceDialogRoutes.current!.id);
  });
  await Renderer.act(async () => tapSurface().props.onPress(touch));
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(controls().visible).toBe(true);
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch);
    tapSurface().props.onPress(touch);
  });
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(controls().visible).toBe(false);
});

test.each(['onPointerCancel', 'onPanResponderTerminate'])('%s prevents a queued surface seek from starting', async cancel => {
  await ready();
  const handlers = () => surface().props;
  const start = event(200, 100);
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(start);
    expect(handlers().onMoveShouldSetPanResponderCapture(start, drag(30))).toBe(true);
    handlers()[cancel]();
    handlers().onPanResponderGrant(start, drag(30));
  });
  expect(native().paused).toBe(false);
  await Renderer.act(async () => {
    handlers().onStartShouldSetPanResponderCapture(start);
    handlers().onMoveShouldSetPanResponderCapture(start, drag(30));
    handlers().onPanResponderGrant(start, drag(30));
  });
  expect(native().paused).toBe(true);
});

test('replacing a clip mid-adjustment resumes brightness polling and discards its volume write', async () => {
  const read = jest.spyOn(require('expo-brightness'), 'getBrightnessAsync');
  const write = jest.spyOn(nativeVolume, 'setNativeVolume').mockResolvedValue(undefined);
  await ready();
  await Renderer.act(async () => {
    surface().props.onPanResponderGrant(event(50), drag(0, 20));
    surface().props.onPanResponderMove(event(50), drag(0, -20));
    surface().props.onPanResponderMove(event(650), drag(0, 30));
  });
  read.mockClear();
  await render({ playbackSession: 2, uri: 'file:///owned/next.mp4' });
  await Renderer.act(async () => native().onLoad({ duration: 80 }));
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(write).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalled();
});

function observePlayerLifecycle() {
  const listeners = new Set<(state: string) => void>();
  jest.spyOn(require('react-native').AppState, 'addEventListener')
    .mockImplementation((kind, fn) => {
      const listener = fn as (state: string) => void;
      if (kind === 'change') listeners.add(listener);
      return { remove: () => { listeners.delete(listener); } };
    });
  return (state: string) => listeners.forEach(fn => fn(state));
}

test.each(['inactive', 'background'])('interrupting a speed hold with %s restores the original rate exactly once', async interruption => {
  const notify = observePlayerLifecycle();
  const onRateChange = jest.fn();
  await render({ rate: 1.25, onRateChange });
  await ready();
  await Renderer.act(async () => holdSurface());
  expect(native().rate).toBe(2);
  onRateChange.mockClear();
  await Renderer.act(async () => {
    notify(interruption);
  });
  expect(native().rate).toBe(1.25);
  await Renderer.act(async () => surface().props.onTouchCancel());
  expect(onRateChange.mock.calls).toEqual([[1.25]]);
});

test.each([true, false])('background cancels a horizontal preview without committing it, background playback %s', async backgroundPlayback => {
  const notify = observePlayerLifecycle();
  useSettingsStore.getState().set('backgroundPlayback', backgroundPlayback);
  await ready();
  await Renderer.act(async () => surface().props.onPanResponderGrant(event(), drag()));
  await Renderer.act(async () => surface().props.onPanResponderMove(event(), drag(40)));
  mockNativeSeek.mockClear();
  await Renderer.act(async () => notify('background'));
  await Renderer.act(async () => surface().props.onPanResponderRelease());
  expect(mockNativeSeek).not.toHaveBeenCalled();
  expect(native().paused).toBe(!backgroundPlayback);
});

test('a seek acknowledgement after background pause cannot restart playback', async () => {
  const notify = observePlayerLifecycle();
  useSettingsStore.getState().set('backgroundPlayback', false);
  await ready();
  await Renderer.act(async () => surface().props.onPanResponderGrant(event(), drag()));
  await Renderer.act(async () => surface().props.onPanResponderMove(event(), drag(40)));
  await Renderer.act(async () => surface().props.onPanResponderRelease());
  const target = mockNativeSeek.mock.calls.at(-1)![0];
  await Renderer.act(async () => notify('background'));
  await Renderer.act(async () => notify('active'));
  await Renderer.act(async () => native().onSeek({ seekTime: target, currentTime: target }));
  expect(native().paused).toBe(true);
});

test.each([
  { firstUp: 1010, nextDown: 1080, jsDelay: 0, double: true },
  { firstUp: 1010, nextDown: 1039, jsDelay: 90, double: false },
  { firstUp: 1010, nextDown: 1311, jsDelay: 70, double: false },
  { firstUp: 1200, nextDown: 1450, jsDelay: 0, double: true },
])('uses native tap times across delayed delivery %#', async ({ firstUp, nextDown, jsDelay, double }) => {
  await ready();
  const paused = native().paused;
  const touch = (timestamp: number) => ({ nativeEvent: { pageX: 140, pageY: 150, timestamp } });
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch(1000));
    tapSurface().props.onPress(touch(firstUp));
    jest.advanceTimersByTime(jsDelay);
    surface().props.onTouchStart(touch(nextDown));
    tapSurface().props.onPress(touch(nextDown + 20));
  });
  expect(native().paused).toBe(double ? !paused : paused);
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(double);
  await Renderer.act(async () => jest.advanceTimersByTime(300));
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(true);
});

test('a hidden paused HUD needs one tap to reveal and one visible back press to leave', async () => {
  const back = jest.fn();
  props = { ...props, onBack: back };
  await ready();
  const controls = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => controls().onPlayPause());
  await Renderer.act(async () => jest.advanceTimersByTime(3000));
  expect(controls().visible).toBe(false);
  const touch = { nativeEvent: { pageX: 24, pageY: 88, timestamp: 4321 } };
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch);
    tapSurface().props.onPress(touch);
    jest.advanceTimersByTime(300);
  });
  expect(controls().visible).toBe(true);
  expect(native().paused).toBe(true);
  expect(back).not.toHaveBeenCalled();
  await Renderer.act(async () => controls().onBack());
  expect(back).toHaveBeenCalledTimes(1);
});

test('an expired first tap resolves on the next down even when that new touch is cancelled', async () => {
  await ready();
  const touch = (timestamp: number) => ({ nativeEvent: { pageX: 140, pageY: 150, timestamp } });
  await Renderer.act(async () => {
    surface().props.onTouchStart(touch(100));
    tapSurface().props.onPress(touch(140));
    surface().props.onTouchStart(touch(441));
  });
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
  await Renderer.act(async () => {
    surface().props.onTouchCancel();
    jest.advanceTimersByTime(300);
  });
  expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
  expect(native().paused).toBe(false);
});
