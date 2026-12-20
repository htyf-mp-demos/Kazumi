jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
import React from 'react';
import { I18nManager, ScrollView } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Svg from 'react-native-svg';
import Renderer from 'react-test-renderer';
import {
  PlayerDanmakuSettingsSheet,
  DanmakuTimeOffsetSheet,
  DanmakuShieldSettingsSheet,
  showPlayerDanmakuSettings,
} from '@/components/PlayerDanmakuSettingsSheet';
import {
  SettingsSliderTile,
  SettingsSwitchTile,
  MaterialSlider,
} from '@/components/SettingsControls';
import { MaterialChip } from '@/components/MaterialUi';
import { SourceRouteBottomSheet } from '@/components/SourceRouteBottomSheet';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import { SourceSheetPager } from '@/components/SourceSheetPager';
import { SourceIconButton } from '@/components/SourceIconButton';
import { PlayerDanmakuCanvas } from '@/services/player-danmaku-canvas';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
import {
  formatDanmakuTimeOffset,
  formatDanmakuOffsetDuration,
} from '@/utils/source-danmaku-offset';
import cases from '../test-support/source-canvas153/cases.json';
import reference from '../test-support/source-canvas153/results.json';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: jest.fn(() => 1),
  ReduceMotion: { Never: 'never' },
  runOnUI: (f: Function) => f,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetModal: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: jest.fn((options: unknown) => options),
}));
let tree: Renderer.ReactTestRenderer | undefined;
const store = () => useSettingsStore.getState();
const initialize = (extra = {}) => {
  for (const [key, value] of Object.entries({ ...cases.defaults, ...extra }))
    store().set(key as never, value as never);
};
async function render(node: React.ReactElement) {
  await Renderer.act(async () => {
    tree = Renderer.create(node);
  });
}
const slider = (title: string) =>
  tree!.root
    .findAllByType(SettingsSliderTile)
    .find(n => n.props.title === title)!;

test.each([false, true])('the M3 slider follows painted endpoint direction, RTL %s', async rtl => {
  const onChange = jest.fn();
  const previousDirection = I18nManager.isRTL;
  I18nManager.isRTL = rtl;
  try {
    await render(
      <MaterialSlider label="校准" min={0} max={100} value={50} onChange={onChange} />,
    );
    const target = tree!.root.findAllByProps({ accessibilityLabel: '校准' })
      .find(node => typeof node.props.onAccessibilityAction === 'function')!;
    await Renderer.act(async () =>
      target.props.onLayout({ nativeEvent: { layout: { width: 100 } } }),
    );
    expect(tree!.root.findByType(Svg).props.style).toEqual(
      rtl ? { transform: [{ scaleX: -1 }] } : undefined,
    );
    await Renderer.act(async () => {
      target.props.onPress({ nativeEvent: { locationX: 8 } });
      target.props.onPress({ nativeEvent: { locationX: 92 } });
      target.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } });
      target.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    });
    expect(onChange.mock.calls).toEqual(
      rtl ? [[100], [0], [51]] : [[0], [100], [51]],
    );
  } finally {
    I18nManager.isRTL = previousDirection;
  }
});
test('a terminated settings slider drag cannot submit more changes', async () => {
  const onChange = jest.fn();
  await render(<MaterialSlider label="校准" min={0} max={100} value={50} onChange={onChange} />);
  const target = tree!.root.findAllByProps({ accessibilityLabel: '校准' })
    .find(node => typeof node.props.onLayout === 'function')!;
  await Renderer.act(async () =>
    target.props.onLayout({ nativeEvent: { layout: { width: 100 } } }),
  );
  const pan = jest.mocked(usePanGesture).mock.calls.at(-1)![0]!;
  await Renderer.act(async () => {
    pan.onActivate?.({ x: 50 } as never);
    pan.onDeactivate?.({ x: 70, canceled: true } as never);
    if (typeof pan.onUpdate === 'function') pan.onUpdate({ x: 70 } as never);
    pan.onDeactivate?.({ x: 70, canceled: false } as never);
  });
  expect(onChange).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    pan.onActivate?.({ x: 50 } as never);
    pan.onDeactivate?.({ x: 92, canceled: false } as never);
  });
  expect(onChange.mock.calls).toEqual([[100]]);
});

test('a slider releases horizontal paging after touch end or when its page becomes inactive', async () => {
  const view = (active: boolean) => (
    <SourceSheetPager labels={['外观', '播放']} width={400} active={active}>
      {index => index === 0 ? (
        <MaterialSlider label="校准" min={0} max={100} value={50} onChange={jest.fn()} />
      ) : null}
    </SourceSheetPager>
  );
  await render(view(true));
  const pager = tree!.root.findAllByType(ScrollView).find(node => node.props.horizontal)!;
  const target = tree!.root.findAllByProps({ accessibilityLabel: '校准' })
    .find(node => typeof node.props.onTouchStart === 'function')!;
  expect(pager.props.scrollEnabled).toBe(true);
  await Renderer.act(async () => target.props.onTouchStart({ nativeEvent: { locationX: 50 } }));
  expect(pager.props.scrollEnabled).toBe(false);
  await Renderer.act(async () => target.props.onTouchEnd());
  expect(pager.props.scrollEnabled).toBe(true);
  await Renderer.act(async () => target.props.onTouchStart({ nativeEvent: { locationX: 50 } }));
  await Renderer.act(async () => tree!.update(view(false)));
  await Renderer.act(async () => tree!.update(view(true)));
  expect(pager.props.scrollEnabled).toBe(true);
});

beforeEach(() => {
  jest.useFakeTimers();
  store().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  for (const e of sourceDialogRoutes.getSnapshot()) {
    sourceDialogRoutes.nativeDismissed(e.id);
  }
  store().reset();
  jest.useRealTimers();
});

test.each(cases.canvas)(
  'executes actual Source scalar canvas/sheet case $id',
  async c => {
    initialize('settings' in c ? c.settings : {});
    const canvas = new PlayerDanmakuCanvas(store().settings);
    canvas.updateSpeed('rate' in c ? c.rate : 1);
    await render(
      <PlayerDanmakuSettingsSheet canvas={canvas} onClose={() => {}} />,
    );
    const expected = reference.canvas.find(v => v.id === c.id)!;
    const snap = () => {
      const option = {
        ...canvas.getSnapshot().option,
        fontFamily: canvas.initial.system ? null : 'SourceCustomFont',
      };
      return {
        cached: canvas.initial,
        option,
        stored: Object.fromEntries(
          Object.keys(cases.defaults).map(k => [
            k,
            store().settings[k as keyof typeof cases.defaults],
          ]),
        ),
        sliderDuration: slider('停留时间').props.value,
      };
    };
    expect(snap()).toEqual(expected.snapshots[0]);
    for (const [i, op] of c.ops.entries()) {
      await Renderer.act(async () => {
        if ('global' in op && op.global)
          for (const [key, value] of Object.entries(op.global))
            store().set(key as never, value as never);
        if ('speed' in op) canvas.updateSpeed(op.speed);
        if ('ui' in op && op.ui) {
          const map: Record<string, string> = {
            fontSize: '字体大小',
            opacity: '不透明度',
            area: '显示区域',
            lineHeight: '行间距',
            duration: '停留时间',
          };
          if (map[op.ui]) slider(map[op.ui]).props.onChange(op.value);
          else if (op.ui === 'follow')
            tree!.root.findByType(SettingsSwitchTile).props.onChange(op.value);
          else {
            const labels: Record<string, string> = {
              scroll: '滚动',
              top: '顶部',
              bottom: '底部',
            };
            const chip = tree!.root
              .findAllByType(MaterialChip)
              .find(n => n.props.label === labels[op.ui!])!;
            // The Dart callback probe includes reselecting an already-selected
            // chip. A physical FilterChip toggle only emits the opposite value.
            if (chip.props.selected !== op.value) chip.props.onPress();
          }
        }
      });
      expect(snap()).toEqual(expected.snapshots[i + 1]);
    }
  },
);

test.each(cases.offset)(
  'executes actual Source offset/init/frame case $id',
  async c => {
    initialize({ danmakuTimeOffset: Number(c.stored) });
    const canvas = new PlayerDanmakuCanvas(store().settings);
    const expected = reference.offset.find(v => v.id === c.id)!;
    await render(<DanmakuTimeOffsetSheet canvas={canvas} onClose={() => {}} />);
    const snap = () => {
      const value = store().settings.danmakuTimeOffset;
      return {
        value,
        stored: value,
        clears: canvas.getSnapshot().generation,
        label: formatDanmakuTimeOffset(value),
        duration: formatDanmakuOffsetDuration(value),
      };
    };
    expect(snap()).toEqual(expected.snapshots[0]);
    if ('disposeBeforeFrame' in c && c.disposeBeforeFrame)
      await Renderer.act(async () => tree!.unmount());
    await Renderer.act(async () => jest.advanceTimersByTime(20));
    expect(snap()).toEqual(expected.snapshots[1]);
    for (const [i, value] of c.updates.entries()) {
      await Renderer.act(async () =>
        tree!.root.findByType(MaterialSlider).props.onChange(value),
      );
      expect(snap()).toEqual(expected.snapshots[i + 2]);
    }
  },
);

test('uses source connected pages and default 75% route height', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  const close = jest.fn();
  await render(
    <PlayerDanmakuSettingsSheet canvas={canvas} onClose={close} />,
  );
  expect(tree!.root.findByType(SourceSheetPager).props.labels).toEqual([
    '外观',
    '播放',
  ]);
  expect(tree!.root.findByType(SourceRouteBottomSheet).props.heightFactor).toBe(
    0.75,
  );
  const dismiss = tree!.root.findByType(SourceIconButton);
  expect(dismiss.props).toMatchObject({ label: '关闭', icon: 'close' });
  await Renderer.act(async () => dismiss.props.onPress());
  expect(close).toHaveBeenCalledTimes(1);
});
test('dismissed player owner cannot persist or apply old sheet controls', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  await render(
    <PlayerDanmakuSettingsSheet canvas={canvas} onClose={() => {}} />,
  );
  const change = slider('字体大小').props.onChange;
  canvas.dispose();
  await Renderer.act(async () => change(44));
  expect(store().settings.danmakuFontSize).toBe(20);
  expect(canvas.getSnapshot().option.fontSize).toBe(20);
});
test('destination pops settings then opens independent offset route', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  const done = showPlayerDanmakuSettings(canvas);
  const old = sourceDialogRoutes.getSnapshot().at(-1)!;
  await Renderer.act(async () => {
    tree = Renderer.create(<>{old.content}</>);
  });
  const item = tree!.root.findAll(
    n => n.props.title === '时间校准' && typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => item.props.onPress());
  const entries = sourceDialogRoutes.getSnapshot();
  expect(entries[0].phase).toBe('reverse');
  expect(entries.at(-1)!.content).toMatchObject({
    type: DanmakuTimeOffsetSheet,
  });
  sourceDialogRoutes.nativeDismissed(entries.at(-1)!.id);
  await done;
});

test('offset controls step by one second, disable limits and restore sync', async () => {
  initialize({ danmakuTimeOffset: 179 });
  const canvas = new PlayerDanmakuCanvas(store().settings);
  await render(<DanmakuTimeOffsetSheet canvas={canvas} onClose={() => {}} />);
  const button = (label: string) =>
    tree!.root.findAll(
      n =>
        n.props.accessibilityRole === 'button' &&
        n.props.accessibilityLabel === label &&
        typeof n.props.onPress === 'function',
    )[0];
  await Renderer.act(async () => button('延后 1 秒').props.onPress());
  expect(store().settings.danmakuTimeOffset).toBe(180);
  expect(button('延后 1 秒').props.disabled).toBe(true);
  await Renderer.act(async () => button('提前 1 秒').props.onPress());
  expect(store().settings.danmakuTimeOffset).toBe(179);
  await Renderer.act(async () => button('恢复同步').props.onPress());
  expect(store().settings.danmakuTimeOffset).toBe(0);
  expect(button('恢复同步').props.disabled).toBe(true);
  expect(tree!.root.findByType(MaterialSlider).props).toMatchObject({
    min: -180,
    max: 180,
    divisions: 36,
  });
  await Renderer.act(async () =>
    tree!.root.findByType(MaterialSlider).props.onChange(-180),
  );
  expect(button('提前 1 秒').props.disabled).toBe(true);
});
test('offset callback retained by an obsolete owner cannot change storage', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  await render(<DanmakuTimeOffsetSheet canvas={canvas} onClose={() => {}} />);
  const change = tree!.root.findByType(MaterialSlider).props.onChange;
  canvas.dispose();
  await Renderer.act(async () => change(60));
  expect(store().settings.danmakuTimeOffset).toBe(0);
  expect(canvas.getSnapshot().generation).toBe(0);
});
test('covered danmaku settings retire queued appearance and calibration changes after returning', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  void sourceDialogRoutes.show(() => null);
  const id = sourceDialogRoutes.current!.id;
  type Route = NonNullable<React.ContextType<typeof SourceDialogRouteContext>>;
  const progress = { value: 1 } as Route['progress'];
  for (const mode of ['appearance', 'offset'] as const) {
    const surface = (isCurrent: boolean) => (
      <SourceDialogRouteContext.Provider value={{ id, progress, isCurrent, reversing: false }}>
        {mode === 'appearance'
          ? <PlayerDanmakuSettingsSheet canvas={canvas} onClose={() => {}} />
          : <DanmakuTimeOffsetSheet canvas={canvas} onClose={() => {}} />}
      </SourceDialogRouteContext.Provider>
    );
    if (!tree) await render(surface(true));
    else await Renderer.act(async () => tree!.update(surface(true)));
    const change = () => tree!.root.findAllByType(MaterialSlider)[0].props.onChange;
    const stale = change();
    const current = store().settings;
    const value = mode === 'appearance' ? 28 : 60;
    await Renderer.act(async () => tree!.update(surface(false)));
    await Renderer.act(async () => tree!.update(surface(true)));
    await Renderer.act(async () => stale(value));
    expect(store().settings).toBe(current);
    await Renderer.act(async () => change()(value));
    expect(store().settings).not.toBe(current);
  }
});
test('revoked owner prevents opening a destination after settings pop', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  const done = showPlayerDanmakuSettings(canvas);
  const first = sourceDialogRoutes.getSnapshot().at(-1)!;
  await render(<>{first.content}</>);
  const item = tree!.root.findAll(
    n => n.props.title === '屏蔽规则' && typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => {
    item.props.onPress();
    canvas.dispose();
  });
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
  await done;
});

test('nested shield cannot start an add from a disposed player owner', async () => {
  initialize();
  const canvas = new PlayerDanmakuCanvas(store().settings);
  await render(
    <DanmakuShieldSettingsSheet canvas={canvas} onClose={() => {}} />,
  );
  const input = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === '关键词或 /正则表达式/' &&
      typeof n.props.onChangeText === 'function',
  )[0];
  await Renderer.act(async () => input.props.onChangeText('owned-rule'));
  const add = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === '添加规则' &&
      typeof n.props.onPress === 'function',
  )[0].props.onPress;
  canvas.dispose();
  await Renderer.act(async () => {
    await add();
  });
  expect(store().settings.danmakuShield).not.toContain('owned-rule');
});

test('page width follows the sheet inside asymmetric side insets', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
  const safe = jest.spyOn(require('react-native-safe-area-context'), 'useSafeAreaInsets')
    .mockReturnValue({ top: 62, bottom: 34, left: 14, right: 6 });
  try {
    initialize();
    const canvas = new PlayerDanmakuCanvas(store().settings);
    await render(<PlayerDanmakuSettingsSheet canvas={canvas} onClose={jest.fn()} />);
    expect(tree!.root.findByType(SourceSheetPager).props.width).toBe(382);
  } finally {
    safe.mockRestore();
    dimensions.mockRestore();
  }
});
