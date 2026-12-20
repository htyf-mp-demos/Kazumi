import React from 'react';
import { AppText } from '@/components/AppText';
import { View } from 'react-native';
import { SourcePlayerPanelSlide } from '@/components/SourcePlayerPanelSlide';
import Renderer from 'react-test-renderer';
import {
  PlayerIconButton,
  PlayerVideoControls,
} from '@/components/PlayerVideoControls';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  ReduceMotion: { Never: 'never' },
  runOnUI: (fn: Function) => fn,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 59, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
const base = {
  visible: true,
  time: 30,
  duration: 120,
  buffered: 90,
  paused: false,
  viewportWidth: 900,
  fullscreen: true,
  onSeek: jest.fn(),
  onPlayPause: jest.fn(),
};
const buttons = () => tree.root.findAllByType(PlayerIconButton);
const labels = () => buttons().map(n => n.props.label);
async function render(overrides: Record<string, unknown> = {}) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls {...{ ...base, ...overrides }} />,
    );
  });
}
beforeEach(() => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 1200, height: 800, scale: 1, fontScale: 1 });
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(e.id);
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('original wide filled-window controls expose direct capture and panel lock', async () => {
  const onCapture = jest.fn(),
    onToggleLock = jest.fn();
  await render({ fillsWindow: true, locked: false, onCapture, onToggleLock });
  expect(labels()).toContain('截图');
  expect(labels()).toContain('锁定面板');
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '截图')!
      .props.onPress(),
  );
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '锁定面板')!
      .props.onPress(),
  );
  expect(onCapture).toHaveBeenCalledTimes(1);
  expect(onToggleLock).toHaveBeenCalledTimes(1);
});
test('the right controls leave adjacent fullscreen and transport buttons touchable', async () => {
  await render({ fillsWindow: true, fullscreen: true });
  const right = tree.root.findAllByType(SourcePlayerPanelSlide)
    .find(node => node.props.testID === 'source-player-right-controls');
  expect(right?.props.pointerEvents).toBe('box-none');
  expect(right?.findAllByType(PlayerIconButton).map(node => node.props.label))
    .toEqual(['截图', '锁定面板']);
});
test('a locked compact surface keeps only unlock while hiding ordinary controls', async () => {
  await render({
    fillsWindow: true,
    locked: true,
    viewportWidth: 400,
    onToggleLock: jest.fn(),
  });
  expect(labels()).toEqual(['解锁面板']);
});
test('gesture HUD paints between the scrims and the control rows', async () => {
  await render({ hud: <View testID="gesture-hud" /> });
  const [topScrim, bottomScrim, topControls] =
    tree.root.findAllByType(SourcePlayerPanelSlide);
  const layer = topScrim.parent!;
  const hud = layer.children.findIndex(
    child => typeof child !== 'string' && child.props.testID === 'gesture-hud',
  );
  expect(hud).toBeGreaterThan(layer.children.indexOf(bottomScrim));
  expect(hud).toBeLessThan(layer.children.indexOf(topControls));
});
test('forward control actually wires the advertised long press skip dialog', async () => {
  await render();
  const forward = buttons().find(n => n.props.label.includes('长按修改时间'))!;
  expect(typeof forward.props.onLongPress).toBe('function');
  await Renderer.act(async () => forward.props.onLongPress());
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
});
test('wide current speed and original aspect/episode-panel controls are rendered', async () => {
  const onToggleSidePanel = jest.fn();
  await render({ rate: 1.75, onToggleSidePanel });
  expect(JSON.stringify(tree.toJSON())).toContain('1.75x');
  expect(buttons().find(n => n.props.label === '视频比例')?.props.icon).toBe(
    'aspectRatio',
  );
  expect(labels()).toContain('选集面板');
  await Renderer.act(async () =>
    buttons()
      .find(n => n.props.label === '选集面板')!
      .props.onPress(),
  );
  expect(onToggleSidePanel).toHaveBeenCalledTimes(1);
});
test('play pause button renders original animated vector geometry rather than a static glyph', async () => {
  await render();
  const button = buttons().find(n => n.props.label === '暂停')!;
  expect(
    button.findAllByType(
      require('@/components/SourcePlayPauseIcon').SourcePlayPauseIcon,
    ),
  ).toHaveLength(1);
});
test('original tablet transport uses side time labels while phone landscape uses above time label', async () => {
  await render();
  const times = tree.root.findAllByType(AppText)
    .filter(node => node.props.style?.fontVariant?.includes('tabular-nums'));
  expect(times[0].props.style).toMatchObject({ start: 0, writingDirection: 'ltr' });
  expect(times[1].props.style).toMatchObject({ end: 0, writingDirection: 'ltr' });
  expect(times.map(node => node.props.children)).toEqual(['00:30', '02:00']);
  expect(
    tree.root.findAllByProps({ testID: 'source-player-side-time-total' })
      .length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => tree.unmount());
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
  await render({ viewportWidth: 844 });
  expect(
    tree.root.findAllByProps({ testID: 'source-player-side-time-total' }),
  ).toHaveLength(0);
});
test('naturally filled mobile landscape hides fullscreen button; PiP keeps compact spacing', async () => {
  await render({ fullscreen: false, fillsWindow: true });
  expect(labels()).not.toContain('全屏');
  await Renderer.act(async () => tree.unmount());
  await render({ isPip: true, viewportWidth: 390 });
  expect(labels()).not.toContain('退出全屏');
});
const progressCases: {
  id: string;
  width: number;
  inset: number;
  current: number;
  buffered: number;
  dragging: boolean;
}[] = require('../test-support/source-panel160/progress-cases.json');
const progressResults: {
  id: string;
  paths: Record<string, unknown>[];
}[] = require('../test-support/source-panel160/progress-results.json');
// Exercise the actual component and its returned drag handler, including empty tracks.
test.each(progressCases)(
  'actual progress renderer matches original complete track painter: $id',
  async c => {
    if (c.dragging)
      jest
        .spyOn(require('react-native').PanResponder, 'create')
        .mockImplementation((config: unknown) => ({ panHandlers: config }));
    await render({
      time: c.current * 100,
      duration: 100,
      buffered: c.buffered * 100,
      viewportWidth: c.inset ? 900 : 390,
    });
    const root = () =>
      tree.root.findAll(
        n =>
          n.props.accessibilityLabel === '播放进度' &&
          typeof n.props.onLayout === 'function',
      )[0];
    await Renderer.act(async () =>
      root().props.onLayout({
        nativeEvent: { layout: { width: c.width, height: 16 } },
      }),
    );
    if (c.inset)
      await Renderer.act(async () =>
        tree.root
          .findAllByProps({ testID: 'source-player-side-time-total' })[0]
          .props.onTextLayout({
            nativeEvent: { lines: [{ width: 42, height: 16 }] },
          }),
      );
    if (c.dragging && c.width > 2 * c.inset + 5)
      await Renderer.act(async () =>
        root().props.onPanResponderGrant({
          nativeEvent: {
            locationX: c.inset + 2.5 + c.current * (c.width - 2 * c.inset - 5),
          },
        }),
      );
    const { Line, Circle } = require('react-native-svg');
    const actual = root()
      .findAll(n => n.type === Line || n.type === Circle)
      .map(n =>
        n.type === Line
          ? {
              op: 'line',
              from: [n.props.x1, n.props.y1],
              to: [n.props.x2, n.props.y2],
              alpha: n.props.strokeOpacity ?? 1,
              width: n.props.strokeWidth,
              cap: n.props.strokeLinecap,
            }
          : {
              op: 'circle',
              center: [n.props.cx, n.props.cy],
              radius: n.props.r,
              alpha: n.props.fillOpacity ?? 1,
            },
      );
    expect(actual).toEqual(progressResults.find(v => v.id === c.id)!.paths);
  },
);

test('HUD icon state layers stay inside the padded 48-point touch target', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerIconButton label="截图" onPress={jest.fn()} />);
  });
  const pressable = tree.root
    .findAllByProps({ accessibilityLabel: '截图' })
    .find(node => typeof node.props.onHoverIn === 'function')!;
  expect(pressable.props.style).toMatchObject({ width: 48, height: 48 });
  const material = () => tree.root.findAllByProps({ testID: 'player-icon-material' })[0];
  expect(material().props.style).toMatchObject({
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#00000000',
  });
  await Renderer.act(async () => pressable.props.onHoverIn());
  expect(material().props.style.backgroundColor).toMatch(/14$/);
  await Renderer.act(async () => pressable.props.onHoverOut());
  await Renderer.act(async () => pressable.props.onFocus());
  expect(material().props.style.backgroundColor).toMatch(/1a$/);
  await Renderer.act(async () => pressable.props.onBlur());
  expect(material().props.style.backgroundColor).toBe('#00000000');
});

test('HUD ink confirms activation and cancels a released gesture with no action', async () => {
  const begin = jest.fn(),
    confirm = jest.fn(),
    cancel = jest.fn(),
    click = jest.fn();
  const ink = jest
    .spyOn(require('@/components/SourceInkRipple'), 'useSourceInkRipple')
    .mockReturnValue({ begin, confirm, cancel, layer: null });
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerIconButton label="截图" onPress={click} />);
    });
    const button = tree.root.findAllByProps({ accessibilityLabel: '截图' })
      .find(node => typeof node.props.onHoverIn === 'function')!;
    await Renderer.act(async () => {
      button.props.onPressIn({ nativeEvent: { locationX: 1, locationY: 10 } });
      button.props.onPressOut();
      button.props.onPress();
      jest.runOnlyPendingTimers();
    });
    expect(begin).toHaveBeenCalledWith([20, 20], [40, 40], expect.any(String));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();

    await Renderer.act(async () => {
      button.props.onPressIn({ nativeEvent: { locationX: 14, locationY: 16 } });
      button.props.onPressOut();
      jest.runOnlyPendingTimers();
    });
    expect(begin).toHaveBeenLastCalledWith([10, 12], [40, 40], expect.any(String));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);

    await Renderer.act(async () => {
      button.props.onPressIn({ nativeEvent: { locationX: 14, locationY: 16 } });
      button.props.onPressOut();
      button.props.onPressIn({ nativeEvent: {} });
      button.props.onPress();
      jest.runOnlyPendingTimers();
    });
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(begin).toHaveBeenLastCalledWith([20, 20], [40, 40], expect.any(String));
    expect(click).toHaveBeenCalledTimes(2);
  } finally {
    ink.mockRestore();
  }
});

test('wide HUD exposes the current speed and uses the padded M3 text button geometry', async () => {
  await render({ rate: 1.5 });
  const button = tree.root.findAllByProps({ accessibilityLabel: '1.5x' })
    .find(node => typeof node.props.onHoverIn === 'function')!;
  expect(button.props.style).toMatchObject({ height: 48 });
  const material = button.findAllByProps({ testID: 'player-text-material' })[0];
  expect(material.props.style).toMatchObject({
    height: 40,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 20,
  });
});

test('progress semantics seek by five percent even before the track is measured', async () => {
  const onSeek = jest.fn();
  await render({ time: 1, duration: 20, onSeek });
  const progress = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onAccessibilityAction === 'function')!;
  const actOnProgress = (actionName: string) =>
    progress.props.onAccessibilityAction({ nativeEvent: { actionName } });
  expect(progress.props.accessibilityActions.map(({name}: {name: string}) => name))
    .toEqual(['increment', 'decrement']);
  await Renderer.act(async () => {
    actOnProgress('increment');
    actOnProgress('decrement');
    actOnProgress('activate');
  });
  expect(onSeek.mock.calls).toEqual([[2], [0]]);
});

test('progress drag reaches the end of a fractional-width track using whole milliseconds', async () => {
  jest.spyOn(require('react-native').PanResponder, 'create')
    .mockImplementation((config: unknown) => ({ panHandlers: config }));
  const onSeek = jest.fn();
  const onSeekUpdate = jest.fn();
  await render({ duration: 20.0009, viewportWidth: 390, onSeek, onSeekUpdate });
  const progress = () => tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onPanResponderGrant === 'function')!;
  await Renderer.act(async () => {
    progress().props.onLayout({ nativeEvent: { layout: { width: 5.5, height: 16 } } });
  });
  await Renderer.act(async () => {
    progress().props.onPanResponderGrant({ nativeEvent: { locationX: 3 } });
    progress().props.onPanResponderRelease();
  });
  expect(onSeekUpdate).toHaveBeenLastCalledWith(20, -1);
  expect(onSeek).toHaveBeenLastCalledWith(20);
});

test('progress hover previews only mouse positions on the track without seeking', async () => {
  const onSeek = jest.fn();
  await render({ time: 10, duration: 100, viewportWidth: 390, onSeek });
  const progress = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onLayout === 'function')!;
  await Renderer.act(async () => {
    progress.props.onLayout({ nativeEvent: { layout: { width: 205, height: 16 } } });
  });
  const hover = (pointerType: string, offsetX: number) =>
    progress.props.onPointerMove({ nativeEvent: { pointerType, offsetX } });
  const tooltip = () => tree.root.findAllByProps({ testID: 'source-player-progress-preview' });
  await Renderer.act(async () => { hover('touch', 102.5); });
  expect(tooltip()).toHaveLength(0);
  await Renderer.act(async () => { hover('mouse', 102.5); });
  expect(tooltip()[0].findByType(AppText).props.children).toBe('00:50');
  await Renderer.act(async () => {
    tooltip()[0].props.onLayout({ nativeEvent: { layout: { width: 50 } } });
    hover('mouse', 204);
  });
  expect(tooltip()[0].props.style).toMatchObject({
    start: 0,
    transform: [{ translateX: 155 }],
  });
  expect(progress.props.accessibilityValue.now).toBe(10);
  await Renderer.act(async () => {
    progress.props.onLayout({ nativeEvent: { layout: { width: 310, height: 16 } } });
  });
  expect(tooltip()).toHaveLength(0);
  await Renderer.act(async () => { hover('mouse', 155); });
  expect(tooltip()[0].findByType(AppText).props.children).toBe('00:50');
  const controls = (visible: boolean) => (
    <PlayerVideoControls {...base} visible={visible} time={10} duration={100}
      viewportWidth={390} onSeek={onSeek} />
  );
  await Renderer.act(async () => { tree.update(controls(false)); });
  expect(tooltip()).toHaveLength(0);
  await Renderer.act(async () => { tree.update(controls(true)); });
  expect(tooltip()).toHaveLength(0);
  await Renderer.act(async () => { hover('mouse', 311); });
  expect(tooltip()).toHaveLength(0);
  expect(onSeek).not.toHaveBeenCalled();
});

test('a canceled mouse drag cannot make the next touch drag show a mouse tooltip', async () => {
  jest.spyOn(require('react-native').PanResponder, 'create')
    .mockImplementation((config: unknown) => ({ panHandlers: config }));
  await render({ duration: 100, viewportWidth: 390 });
  const bar = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onPanResponderGrant === 'function')!;
  const tooltip = () => tree.root.findAllByProps({ testID: 'source-player-progress-preview' });
  await Renderer.act(async () => {
    bar.props.onLayout({ nativeEvent: { layout: { width: 205, height: 16 } } });
  });
  const grant = () => bar.props.onPanResponderGrant({ nativeEvent: { locationX: 100 } });
  await Renderer.act(async () => {
    bar.props.onPointerDown({ nativeEvent: { pointerType: 'mouse' } });
    grant();
  });
  expect(tooltip()).not.toHaveLength(0);
  await Renderer.act(async () => { bar.props.onPanResponderTerminate(); });
  expect(tooltip()).toHaveLength(0);
  await Renderer.act(async () => { grant(); });
  expect(tooltip()).toHaveLength(0);
});

test('progress semantics derive the current percentage from whole milliseconds', async () => {
  await render({ time: 0.0159, duration: 1.0309, viewportWidth: 390 });
  const progress = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onAccessibilityAction === 'function')!;
  expect(progress.props.accessibilityValue).toMatchObject({ now: 1, text: '1%' });
});

test('covering the player cancels a progress-bar drag and blocks new seek actions', async () => {
  jest.spyOn(require('react-native').PanResponder, 'create')
    .mockImplementation((config: unknown) => ({ panHandlers: config }));
  let current = true;
  const onSeek = jest.fn(), onSeekEnd = jest.fn();
  await render({ viewportWidth: 390, onSeek, onSeekEnd, isCurrent: () => current });
  const bar = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onPanResponderGrant === 'function')!;
  await Renderer.act(async () => {
    bar.props.onLayout({ nativeEvent: { layout: { width: 205, height: 16 } } });
  });
  await Renderer.act(async () => {
    bar.props.onPanResponderGrant({ nativeEvent: { locationX: 100 } });
  });
  current = false;
  await Renderer.act(async () => {
    bar.props.onPanResponderRelease();
    bar.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
  });
  expect(onSeekEnd).toHaveBeenCalledWith(true, -1);
  expect(onSeek).not.toHaveBeenCalled();
  expect(bar.props.onStartShouldSetPanResponder()).toBe(false);
});

test('a queued progress accessibility action cannot seek after the control bar hides', async () => {
  const onSeek = jest.fn();
  const controls = (visible: boolean) => (
    <PlayerVideoControls {...base} visible={visible} viewportWidth={390} onSeek={onSeek} />
  );
  await Renderer.act(async () => { tree = Renderer.create(controls(true)); });
  const action = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onAccessibilityAction === 'function')!
    .props.onAccessibilityAction;
  await Renderer.act(async () => { tree.update(controls(false)); });
  await Renderer.act(async () => { action({ nativeEvent: { actionName: 'increment' } }); });
  expect(onSeek).not.toHaveBeenCalled();
});

test('progress drag revalidates the track when a queued grant or release arrives', async () => {
  jest.spyOn(require('react-native').PanResponder, 'create')
    .mockImplementation((config: unknown) => ({ panHandlers: config }));
  const onSeekStart = jest.fn(() => 7);
  const onSeekEnd = jest.fn();
  await render({ viewportWidth: 390, onSeekStart, onSeekEnd });
  const bar = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onPanResponderGrant === 'function')!;
  const layout = (width: number) => bar.props.onLayout({ nativeEvent: { layout: { width } } });
  const grant = () => bar.props.onPanResponderGrant({ nativeEvent: { locationX: 100 } });
  await Renderer.act(async () => { layout(205); });
  expect(bar.props.onStartShouldSetPanResponder()).toBe(true);
  await Renderer.act(async () => { layout(5); });
  await Renderer.act(async () => { grant(); });
  expect(onSeekStart).not.toHaveBeenCalled();
  await Renderer.act(async () => { layout(205); });
  await Renderer.act(async () => { grant(); });
  expect(onSeekStart).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => { layout(5); });
  // A transient empty layout can recover before the old release arrives.
  expect(onSeekEnd).toHaveBeenCalledWith(true, 7);
  await Renderer.act(async () => { layout(205); });
  await Renderer.act(async () => { bar.props.onPanResponderRelease(); });
  expect(onSeekEnd).toHaveBeenCalledTimes(1);
  expect(onSeekEnd).toHaveBeenCalledWith(true, 7);
});

test.each(['onPointerCancel', 'onTouchCancel', 'background'])(
  'progress %s discards the preview and ignores a late release',
  async cancelEvent => {
    const listeners = new Set<(state: string) => void>();
    jest.spyOn(require('react-native').AppState, 'addEventListener')
      .mockImplementation((kind, fn) => {
        const listener = fn as (state: string) => void;
        if (kind === 'change') listeners.add(listener);
        return { remove: () => { listeners.delete(listener); } };
      });
    jest.spyOn(require('react-native').PanResponder, 'create')
      .mockImplementation((config: unknown) => ({ panHandlers: config }));
    const onSeekEnd = jest.fn();
    await render({ viewportWidth: 390, onSeekStart: () => 7, onSeekEnd });
    const bar = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
      .find(node => typeof node.props.onPanResponderGrant === 'function')!;
    await Renderer.act(async () => {
      bar.props.onLayout({ nativeEvent: { layout: { width: 205 } } });
    });
    await Renderer.act(async () => {
      bar.props.onPanResponderGrant({ nativeEvent: { locationX: 100 } });
    });
    await Renderer.act(async () => {
      if (cancelEvent === 'background') listeners.forEach(fn => fn('background'));
      else bar.props[cancelEvent]?.();
    });
    expect(onSeekEnd).toHaveBeenCalledWith(true, 7);
    await Renderer.act(async () => { bar.props.onPanResponderRelease(); });
    expect(onSeekEnd).toHaveBeenCalledTimes(1);
  },
);

test('timeline stays physical LTR and ignores a delayed minute preview layout after crossing an hour', async () => {
  await render({ duration: 7200, viewportWidth: 390 });
  const progress = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
    .find(node => typeof node.props.onLayout === 'function')!;
  expect(progress.props.style.direction).toBe('ltr');
  await Renderer.act(async () => progress.props.onLayout({ nativeEvent: { layout: { width: 205 } } }));
  const hover = (offsetX: number) => progress.props.onPointerMove({ nativeEvent: { pointerType: 'mouse', offsetX } });
  const preview = () => tree.root.findAllByProps({ testID: 'source-player-progress-preview' })[0];
  await Renderer.act(async () => hover(52.5));
  const oldLayout = preview().props.onLayout;
  await Renderer.act(async () => oldLayout({ nativeEvent: { layout: { width: 50 } } }));
  await Renderer.act(async () => hover(204));
  expect(preview().findByType(AppText).props.children).toBe('02:00:00');
  expect(preview().props.style.opacity).toBe(0);
  await Renderer.act(async () => preview().props.onLayout({ nativeEvent: { layout: { width: 76 } } }));
  await Renderer.act(async () => oldLayout({ nativeEvent: { layout: { width: 50 } } }));
  expect(preview().props.style.transform).toEqual([{ translateX: 129 }]);
});
