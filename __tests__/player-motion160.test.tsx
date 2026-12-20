import React from 'react';
import Renderer from 'react-test-renderer';
import { SourcePlayPauseIcon } from '@/components/SourcePlayPauseIcon';
import { SourcePlayerPanelSlide, useSourcePlayerPanelMotion } from '@/components/SourcePlayerPanelSlide';
import { PlayerIconButton, PlayerVideoControls } from '@/components/PlayerVideoControls';
import { FlutterCircularProgress, sourceCircularProgressArc } from '@/components/FlutterCircularProgress';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PlayerMoreMenu } from '@/components/PlayerMoreMenu';
import { PageOverlayHost } from '@/components/PageOverlay';
import { SourceTooltipLayerContext } from '@/components/SourceTooltipLayer';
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
test('HUD tooltip long press consumes a tap and preserves the custom shortcut', async () => {
  const tap = jest.fn(), shortcut = jest.fn();
  const button = () => tree.root.findAll(node =>
    typeof node.props.onPress === 'function' && node.props.accessibilityLabel === 'HUD',
  )[0];
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerIconButton label="HUD" onPress={tap} />);
  });
  expect(button().props.unstable_pressDelay + button().props.delayLongPress).toBe(500);
  await Renderer.act(async () => {
    button().props.onTouchStart({ nativeEvent: { identifier: 1 } });
    button().props.onLongPress();
    button().props.onPress();
  });
  expect(tap).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree.update(<PlayerIconButton label="HUD" onPress={tap} onLongPress={shortcut} />),
  );
  await Renderer.act(async () => button().props.onLongPress());
  expect(shortcut).toHaveBeenCalledTimes(1);
});

test('hiding the HUD drops the active hint and retires its queued long press', async () => {
  const entries = new Set<string>();
  const layer = {
    root: { current: null },
    put: (id: string) => entries.add(id),
    drop: (id: string) => entries.delete(id),
    subscribe: () => () => {},
    geometry: () => ({ layout: { x: 0, y: 0, width: 390, height: 844 }, keyboardTop: null }),
    update: () => {},
  };
  const render = (visible: boolean) => (
    <SourceTooltipLayerContext.Provider value={layer}>
      <PlayerVideoControls visible={visible} time={0} buffered={0}
        duration={20} paused={false} viewportWidth={390}
        onSeek={jest.fn()} onPlayPause={jest.fn()} />
    </SourceTooltipLayerContext.Provider>
  );
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  const hold = tree.root.findAll(node =>
    node.props.accessibilityLabel === '更多选项' &&
    typeof node.props.onLongPress === 'function',
  )[0].props.onLongPress;
  await Renderer.act(async () => hold());
  expect(entries.size).toBe(1);
  await Renderer.act(async () => tree.update(render(false)));
  expect(entries.size).toBe(0);
  await Renderer.act(async () => hold());
  expect(entries.size).toBe(0);
  await Renderer.act(async () => tree.update(render(true)));
  await Renderer.act(async () => hold());
  expect(entries.size).toBe(0);
});

test('the compact danmaku HUD disables input while loading and restores the toggle', async () => {
  const toggle = jest.fn();
  const props = {
    visible: true,
    time: 0,
    buffered: 0,
    duration: 20,
    paused: false,
    viewportWidth: 390,
    onSeek: jest.fn(),
    onPlayPause: jest.fn(),
    onToggleDanmaku: toggle,
  };
  const button = (label: string) => tree.root.findAll(
    node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => { tree = Renderer.create(<PlayerVideoControls {...props} />); });
  const queuedPress = button('打开弹幕').props.onPress;
  await Renderer.act(async () => tree.update(<PlayerVideoControls {...props} danmakuLoading />));
  expect(button('弹幕加载中...').props.accessibilityState.disabled).toBe(true);
  expect(tree.root.findAllByType(FlutterCircularProgress)).toHaveLength(1);
  await Renderer.act(async () => queuedPress());
  expect(toggle).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.update(<PlayerVideoControls {...props} danmakuEnabled />));
  await Renderer.act(async () => button('关闭弹幕').props.onPress());
  expect(toggle).toHaveBeenCalledTimes(1);
});
test.each([
  [0, -1.5707963267948966, 0.001],
  [200, -0.7695747262141496, 1.7279613845275397],
  [666.5, 1.099274657140443, 4.71238898038469],
  [1000, 6.090148586736338, 1.057552069757191],
  [1333, 2.198549314280886, 0.001],
  [2222, 1.6398996164675306, 2.549283385599879],
  [3999, 3.4540552892528646, 0.001],
])('circular progress at %d ms matches the Flutter arc sample', (time, start, sweep) => {
  const arc = sourceCircularProgressArc(time);
  expect(arc.start).toBeCloseTo(start, 10);
  expect(arc.sweep).toBeCloseTo(sweep, 10);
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

test('play/pause reads the live frame when its animation reaches the UI thread', async () => {
  const motion = require('react-native-reanimated');
  const pending: (() => void)[] = [];
  const schedule = jest.spyOn(motion, 'runOnUI').mockImplementation(
    (worklet: any) => (...args: unknown[]) => {
      pending.push(() => worklet(...args));
    },
  );
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<SourcePlayPauseIcon playing />);
    });
    const { value } = tree.root.findAll(n => n.props.frame && n.props.value)[0].props;
    await Renderer.act(async () => {
      tree.update(<SourcePlayPauseIcon playing={false} />);
    });
    expect(motion.withTiming).not.toHaveBeenCalled();
    value.value = 0.4;
    await Renderer.act(async () => { pending.forEach(run => run()); });
    expect(motion.withTiming).toHaveBeenLastCalledWith(
      0,
      expect.objectContaining({ duration: 120 }),
    );
  } finally {
    schedule.mockRestore();
  }
});

test('a queued HUD retarget cannot animate after the player panel unmounts', async () => {
  const motion = require('react-native-reanimated');
  const pending: (() => void)[] = [];
  const schedule = jest.spyOn(motion, 'runOnUI').mockImplementation(
    worklet => (...args: unknown[]) => {
      if (typeof worklet === 'function') pending.push(() => worklet(...args));
    },
  );
  function Probe() {
    useSourcePlayerPanelMotion(true, false);
    return null;
  }
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    expect(pending).toHaveLength(1);
    await Renderer.act(async () => tree.update(<></>));
    await Renderer.act(async () => pending[0]());
    expect(motion.withTiming).not.toHaveBeenCalled();
  } finally {
    schedule.mockRestore();
  }
});

test('top controls still accept a touch while sliding out, then reject it once fully hidden', async () => {
  const props = {
    visible: false,
    time: 0,
    buffered: 0,
    duration: 20,
    paused: true,
    viewportWidth: 390,
    onSeek: jest.fn(),
    onPlayPause: jest.fn(),
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerVideoControls {...props} />);
  });
  const top = tree.root.findAllByType(SourcePlayerPanelSlide)
    .find(node => node.props.direction === -1 && !node.props.extent)!;
  const anchor = tree.root.findAllByProps({ testID: 'source-player-more-anchor' })
    .find(node => jest.isMockFunction(node.instance?.measureInWindow))!;
  const more = top.findAllByProps({ accessibilityLabel: '更多选项' })
    .find(node => typeof node.props.onPress === 'function')!;
  top.props.progress.value = 0.5;
  expect(top.props.pointerEvents).toBe('box-none');
  await Renderer.act(async () => more.props.onPress());
  expect(anchor.instance.measureInWindow).toHaveBeenCalledTimes(1);
  top.props.progress.value = 0;
  await Renderer.act(async () => more.props.onPress());
  expect(anchor.instance.measureInWindow).toHaveBeenCalledTimes(1);
});

test('collect menu waits for a nonempty native anchor', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <PlayerVideoControls visible time={0} buffered={0} duration={20} paused
          onSeek={jest.fn()} onPlayPause={jest.fn()} />
        <PageOverlayHost />
      </>,
    );
  });
  const button = tree.root.findAllByProps({ accessibilityLabel: '未追' })
    .find(node => typeof node.props.onPress === 'function')!;
  const anchor = tree.root.findAllByProps({ testID: 'source-player-collect-anchor' })
    .find(node => jest.isMockFunction(node.instance?.measureInWindow))!;
  const measure = anchor.instance.measureInWindow;
  measure.mockImplementationOnce((callback: Function) => callback(0, 0, 0, 0));
  await Renderer.act(async () => button.props.onPress());
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  measure.mockImplementationOnce((callback: Function) => callback(180, 80, 40, 40));
  await Renderer.act(async () => button.props.onPress());
  expect(tree.root.findByType(MaterialMenu).props.anchor).toEqual({
    x: 180, y: 80, width: 40, height: 40,
  });
  const oldMenu = tree.root.findByType(MaterialMenu).props;
  await Renderer.act(async () => oldMenu.onClose());
  measure.mockImplementationOnce((callback: Function) => callback(200, 90, 40, 40));
  await Renderer.act(async () => button.props.onPress());
  await Renderer.act(async () => oldMenu.onClose());
  expect(tree.root.findByType(MaterialMenu).props.anchor.x).toBe(200);
  expect(oldMenu.isCurrent()).toBe(false);
});

test('retired more menu cannot dismiss its replacement', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <PlayerVideoControls visible time={0} buffered={0} duration={20} paused
          onSeek={jest.fn()} onPlayPause={jest.fn()} />
        <PageOverlayHost />
      </>,
    );
  });
  const open = tree.root.findAllByProps({ accessibilityLabel: '更多选项' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  const anchor = tree.root.findAllByProps({ testID: 'source-player-more-anchor' })
    .find(node => jest.isMockFunction(node.instance?.measureInWindow))!;
  const measure = anchor.instance.measureInWindow;
  measure.mockImplementationOnce((callback: Function) => callback(180, 80, 40, 40));
  await Renderer.act(async () => open());
  const oldMenu = tree.root.findByType(PlayerMoreMenu).props;
  await Renderer.act(async () => oldMenu.onClose());
  measure.mockImplementationOnce((callback: Function) => callback(200, 90, 40, 40));
  await Renderer.act(async () => open());
  await Renderer.act(async () => oldMenu.onClose());
  expect(tree.root.findByType(PlayerMoreMenu).props.anchor.x).toBe(200);
  expect(oldMenu.isCurrent()).toBe(false);
});

test('a queued fast-forward press uses the latest displayed position and skip duration', async () => {
  const onSeek = jest.fn();
  const render = (time: number, skipSeconds: number) => (
    <PlayerVideoControls visible time={time} skipSeconds={skipSeconds}
      buffered={0} duration={300} paused onSeek={onSeek} onPlayPause={jest.fn()} />
  );
  await Renderer.act(async () => { tree = Renderer.create(render(5, 80)); });
  const press = tree.root.findAllByProps({ accessibilityLabel: '快进80秒，长按修改时间' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => tree.update(render(7, 45)));
  await Renderer.act(async () => press());
  expect(onSeek).toHaveBeenCalledWith(52);
});

test('transport and right toolbar buttons slide out with their touch targets', async () => {
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 800, height: 450, fontScale: 1, scale: 2 });
  const onPlayPause = jest.fn(), onCapture = jest.fn(), onToggleLock = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoControls visible={false} fillsWindow fullscreen viewportWidth={800} disableAnimations={false}
        time={0} buffered={0} duration={20} paused onSeek={() => {}}
        onPlayPause={onPlayPause} onCapture={onCapture} onToggleLock={onToggleLock} />,
    );
  });
  const slides = tree.root.findAllByType(SourcePlayerPanelSlide);
  const right = slides.find(node => node.props.axis === 'x')!;
  const bottom = slides.find(node => node.props.direction === undefined && !node.props.extent && !node.props.axis)!;
  const press = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress();
  expect(right.props.pointerEvents).toBe('box-none');
  expect(bottom.props.pointerEvents).toBe('auto');
  for (const fraction of [0.5, 0]) {
    right.props.progress.value = fraction;
    await Renderer.act(async () => {
      press('播放');
      press('截图');
      press('锁定面板');
    });
  }
  for (const action of [onPlayPause, onCapture, onToggleLock])
    expect(action).toHaveBeenCalledTimes(1);
  size.mockRestore();
});

test('the sliding progress track accepts touch and preserves the acquired drag', async () => {
  const responder = jest.spyOn(require('react-native').PanResponder, 'create')
    .mockImplementation((config: unknown) => ({ panHandlers: config }));
  const onSeek = jest.fn(), onSeekEnd = jest.fn();
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <PlayerVideoControls visible={false} viewportWidth={390} disableAnimations={false}
          time={0} buffered={0} duration={20} paused onSeek={onSeek}
          onPlayPause={() => {}} onSeekStart={() => 4} onSeekEnd={onSeekEnd} />,
      );
    });
    const top = tree.root.findAllByType(SourcePlayerPanelSlide)
      .find(node => node.props.direction === -1 && !node.props.extent)!;
    const bar = tree.root.findAllByProps({ accessibilityLabel: '播放进度' })
      .find(node => typeof node.props.onPanResponderGrant === 'function')!;
    await Renderer.act(async () => {
      bar.props.onLayout({ nativeEvent: { layout: { width: 205 } } });
    });
    expect(bar.props.onStartShouldSetPanResponder()).toBe(false);
    top.props.progress.value = 0.5;
    expect(bar.props.onStartShouldSetPanResponder()).toBe(true);
    await Renderer.act(async () => {
      bar.props.onPanResponderGrant({ nativeEvent: { locationX: 100 } });
      bar.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    });
    expect(onSeek).not.toHaveBeenCalled();
    expect(bar.props.onStartShouldSetPanResponder()).toBe(false);
    top.props.progress.value = 0;
    await Renderer.act(async () => bar.props.onPanResponderRelease());
    expect(onSeekEnd).toHaveBeenCalledWith(false, 4);
    expect(bar.props.onStartShouldSetPanResponder()).toBe(false);
  } finally {
    responder.mockRestore();
  }
});

test('queued HUD presses delegate to the current player before the displayed time updates', async () => {
  const onSeek = jest.fn(), forward = jest.fn();
  const render = (onSkipForward?: () => void) => (
    <PlayerVideoControls visible time={5} skipSeconds={80} onSkipForward={onSkipForward}
      buffered={0} duration={300} paused onSeek={onSeek} onPlayPause={jest.fn()} />
  );
  await Renderer.act(async () => { tree = Renderer.create(render()); });
  const press = tree.root.findAllByProps({ accessibilityLabel: '快进80秒，长按修改时间' })
    .find(node => typeof node.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => tree.update(render(forward)));
  await Renderer.act(async () => { press(); press(); });
  expect(forward).toHaveBeenCalledTimes(2);
  expect(onSeek).not.toHaveBeenCalled();
});

test('inline portrait controls discard the last fullscreen video width on the first render', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <PlayerVideoControls visible viewportWidth={874} playerOrigin={{ x: 0, y: 62 }}
          time={0} buffered={0} duration={20} paused onSeek={jest.fn()} onPlayPause={jest.fn()} />,
      );
    });
    expect(tree.root.findAllByProps({ accessibilityLabel: '超分辨率' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: '更多选项' }).length).toBeGreaterThan(0);
  } finally {
    dimensions.mockRestore();
  }
});
