type SourceCase = { id: string | number; [key: string]: any };
import React from 'react';
import Renderer from 'react-test-renderer';
import { AccessibilityInfo, Animated, View } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import Svg, { Rect } from 'react-native-svg';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import {
  SourcePlayerSpeedHud,
  SourcePlayerAdjustmentHud,
  SourcePlayerSeekHud,
} from '@/components/SourcePlayerHuds';
import { sourceHudTrack, sourceSeekHud } from '@/utils/source-player-hud';
const cases: {
    hud: SourceCase[];
    geometry: SourceCase[];
  } = require('../test-support/source-hud155/cases.json'),
  reference = require('../test-support/source-hud155/results.json');
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
});
test.each(cases.hud)(
  'matches actual Source HUD getters/retained visible model: $id',
  async (c: any) => {
    let props = { visible: false, ...c.initial };
    const expected = reference.hud.find((x: any) => x.id === c.id).snapshots;
    const node = () =>
      c.kind === 'speed' ? (
        <SourcePlayerSpeedHud visible={props.visible} speed={props.value} />
      ) : c.kind === 'seek' ? (
        <SourcePlayerSeekHud
          visible={props.visible}
          current={props.current}
          player={props.player}
          duration={props.duration}
          direction={props.direction}
          cancelPending={props.cancel}
        />
      ) : (
        <SourcePlayerAdjustmentHud
          visible={props.visible}
          type={c.kind}
          value={props.value}
        />
      );
    const check = async (index: number) => {
      await Renderer.act(async () => {
        jest.advanceTimersByTime(240);
      });
      const e = expected[index],
        texts = tree.root.findAllByType(FlutterText).map(v => v.props.children);
      if (c.kind === 'speed' || c.kind === 'seek') {
        const surface = tree.root
          .findAllByProps({ testID: `source-${c.kind}-hud` })
          .find(item => typeof item.type === 'string')!;
        expect(surface.props.accessible).toBe(props.visible);
        expect(surface.props.accessibilityElementsHidden).toBe(!props.visible);
        expect(surface.props.accessibilityLabel).toBe(
          c.kind === 'speed' ? e.text : texts.join('，'),
        );
      }
      if (c.kind === 'speed' || c.kind === 'seek') {
        for (const label of tree.root.findAllByType(FlutterText)) {
          expect(label.props.numberOfLines).toBe(1);
          expect(label.props.style.includeFontPadding).toBe(false);
        }
      }
      if (c.kind === 'speed') expect(texts).toContain(e.text);
      else if (c.kind === 'seek') {
        const m = sourceSeekHud(
          e.current,
          e.player,
          e.duration,
          e.direction,
          e.cancel,
        );
        expect(m.forward).toBe(e.forward);
        expect(m.progress).toBe(e.progress);
        expect(m.primary).toBe(e.cancel ? '松开取消' : e.offset);
        expect(texts).toEqual([m.primary, m.secondary]);
      } else
        expect(tree.root.findAllByType(AppIcon).map(v => v.props.name)).toEqual(
          [e.icon],
        );
    };
    await Renderer.act(async () => {
      tree = Renderer.create(node());
    });
    await check(0);
    for (const [i, step] of c.steps.entries()) {
      props = { ...props, ...step };
      await Renderer.act(async () => tree.update(node()));
      await check(i + 1);
    }
  },
);
test.each(cases.geometry.map((c: any, i: number) => ({ ...c, id: i })))(
  'matches unchanged Source HudSlider preferred rect and clipped segment paint: $id',
  (c: any) => {
    const e = reference.geometry[c.id],
      g = sourceHudTrack(c.width, c.height, c.progress, c.rtl);
    expect([g.effectiveLeft, g.top, g.effectiveRight, g.bottom]).toEqual(
      e.preferred,
    );
    expect(g.thumb).toBe(e.thumb);
    const paint = [];
    if (g.leftEnd > g.left) {
      const w = Math.max(14, g.leftEnd - g.left);
      paint.push({
        clip: [g.left, g.top, g.leftEnd, g.bottom],
        rect: [g.left, g.top, g.left + w, g.bottom],
        radii: [12, 2, 2, 12],
        color: g.rtl ? 'inactive' : 'active',
      });
    }
    if (g.right > g.rightStart) {
      const w = Math.max(14, g.right - g.rightStart);
      paint.push({
        clip: [g.rightStart, g.top, g.right, g.bottom],
        rect: [g.right - w, g.top, g.right, g.bottom],
        radii: [2, 12, 12, 2],
        color: g.rtl ? 'active' : 'inactive',
      });
    }
    expect(paint).toEqual(e.paint);
  },
);

test('the rounded surface retains both shadows without a clipping ancestor inside the HUD', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePlayerAdjustmentHud visible type="volume" value={50} />,
    );
  });
  const decorated = tree.root.findAll(
    n => typeof n.type === 'string' && n.props.style?.boxShadow,
  )[0];
  expect(decorated.props.style).toMatchObject({ borderRadius: 30 });
  for (let parent = decorated.parent; parent; parent = parent.parent) {
    expect(parent.props.style?.overflow).not.toBe('hidden');
  }
  expect(decorated.props.style.boxShadow).toHaveLength(2);
});
test('outgoing AnimatedSwitcher glyph retains its old foreground color across an icon/type change', async () => {
  const colors = require('@/theme/colors');
  const palette = colors.materialPalette('#6750a4', false);
  const spy = jest.spyOn(colors, 'useThemeColors').mockReturnValue({
    ...palette,
    onTertiary: '#ff0000',
    onPrimary: '#0000ff',
  });
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourcePlayerAdjustmentHud visible type="brightness" value={0.8} />,
      );
    });
    await Renderer.act(async () =>
      tree.update(
        <SourcePlayerAdjustmentHud visible type="volume" value={80} />,
      ),
    );
    const glyphs = tree.root
      .findAllByType(AppIcon)
      .map(n => ({ name: n.props.name, color: n.props.color }));
    expect(glyphs).toContainEqual({ name: 'brightnessHigh', color: '#ff0000' });
    expect(glyphs).toContainEqual({ name: 'volumeUp', color: '#0000ff' });
  } finally {
    spy.mockRestore();
  }
});

test('disabling animations during HUD exit settles opacity and shadow for an unchanged target', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  });
  const setValue = jest.spyOn(Animated.Value.prototype, 'setValue');
  try {
    const node = (visible: boolean, disableAnimations = false) => (
      <SourcePlayerAdjustmentHud
        visible={visible}
        type="volume"
        value={50}
        disableAnimations={disableAnimations}
      />
    );
    await Renderer.act(async () => {
      tree = Renderer.create(node(true));
    });
    const glow = () =>
      tree.root.find(
        item => typeof item.type === 'string' && item.props.style?.boxShadow,
      ).props.style.boxShadow[0].color;
    await Renderer.act(async () => tree.update(node(false)));
    expect(glow()).toMatch(/,0\.24\)$/);
    setValue.mockClear();
    await Renderer.act(async () => tree.update(node(false, true)));
    expect(glow()).toMatch(/,0\)$/);
    expect(setValue).toHaveBeenCalledWith(0);
    expect(setValue).toHaveBeenCalledWith(0.92);
  } finally {
    timing.mockRestore();
    setValue.mockRestore();
  }
});

test('seek fill clips inside the rounded content while its outer shadows remain free', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePlayerSeekHud visible current={8000} player={6000} duration={10000} direction={1} cancelPending={false} />,
    );
  });
  const content = tree.root.findAllByProps({ testID: 'source-seek-hud-content' })[0];
  expect(content.props.style).toEqual({ borderRadius: 29, overflow: 'hidden' });
  const fill = content.findAll(node => node.props.style?.width === '80%')[0];
  expect(fill.parent?.props.pointerEvents).toBe('none');
  expect(fill.parent?.props.style).toEqual(expect.arrayContaining([
    { direction: 'ltr', alignItems: 'flex-start' },
  ]));
  const surface = tree.root.findAll(node => typeof node.type === 'string' && node.props.style?.boxShadow)[0];
  expect(surface.props.style.overflow).toBeUndefined();
  expect(surface.props.style.boxShadow).toHaveLength(2);
});

test('seek progress uses the original millisecond duration guard', () => {
  expect(sourceSeekHud(0.2, 0.1, 0.6, 1, false).progress).toBe(0);
});

test('adjustment HUD exposes a read-only percentage and hides it when dismissed', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePlayerAdjustmentHud visible type="brightness" value={0.27} />,
    );
  });
  const meter = () =>
    tree.root.findAllByProps({ accessibilityRole: 'progressbar' })[0].props;
  expect(meter()).toMatchObject({
    accessibilityLabel: '亮度',
    accessibilityValue: { min: 0, max: 100, now: 27, text: '27%' },
  });
  expect(meter().onAccessibilityAction).toBeUndefined();
  await Renderer.act(async () =>
    tree.update(<SourcePlayerAdjustmentHud visible type="volume" value={180} />),
  );
  expect(meter()).toMatchObject({
    accessibilityLabel: '音量',
    accessibilityValue: { min: 0, max: 100, now: 100, text: '100%' },
  });
  await Renderer.act(async () =>
    tree.update(
      <SourcePlayerAdjustmentHud visible={false} type="brightness" value={0} />,
    ),
  );
  const hud = tree.root
    .findAllByProps({ testID: 'source-adjustment-hud' })
    .find(node => typeof node.type === 'string')!;
  expect(hud.props.accessibilityElementsHidden).toBe(true);
  expect(hud.props.importantForAccessibility).toBe('no-hide-descendants');
});

test('adjustment track waits for valid bounds and paints the source thumb after layout', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePlayerAdjustmentHud visible type="volume" value={50} />,
    );
  });
  const track = () =>
    tree.root.findAllByProps({ testID: 'source-adjustment-track' })
      .find(node => typeof node.props.onLayout === 'function')!;
  expect(track().findAllByType(Svg)).toHaveLength(0);
  await Renderer.act(async () =>
    track().props.onLayout({ nativeEvent: { layout: { width: 3 } } }),
  );
  expect(track().findAllByType(Svg)).toHaveLength(0);
  await Renderer.act(async () =>
    track().props.onLayout({ nativeEvent: { layout: { width: 140 } } }),
  );
  const thumb = track().findAllByType(Rect).find(node => node.props.rx === 2);
  expect(thumb?.props).toMatchObject({ x: 68, width: 4, height: 40 });
});

test('a delayed initial reduced-motion read cannot undo a newer native setting', async () => {
  let resolve!: (enabled: boolean) => void;
  const initial = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockReturnValue(new Promise<boolean>(done => { resolve = done; }));
  let update!: (enabled: boolean) => void;
  const accessibility: {
    addEventListener(
      event: 'reduceMotionChanged',
      listener: (enabled: boolean) => void,
    ): { remove(): void };
  } = AccessibilityInfo;
  const subscription = jest.spyOn(accessibility, 'addEventListener')
    .mockImplementation((_event, listener) => {
      update = listener;
      return { remove: jest.fn() };
    });
  function Probe() {
    return <View testID={useReducedMotion() ? 'reduced' : 'normal'} />;
  }
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    await Renderer.act(async () => update(true));
    await Renderer.act(async () => resolve(false));
    expect(tree.root.findAllByProps({ testID: 'reduced' }).length).toBeGreaterThan(0);
  } finally {
    initial.mockRestore();
    subscription.mockRestore();
  }
});

test('new motion consumers use the live setting without another native read', async () => {
  const initial = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  const listeners: ((value: boolean) => void)[] = [];
  const accessibility: {
    addEventListener(
      event: 'reduceMotionChanged',
      listener: (enabled: boolean) => void,
    ): { remove(): void };
  } = AccessibilityInfo;
  const subscription = jest.spyOn(accessibility, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
  function Probe({ name }: { name: string }) {
    return <View testID={`${name}-${useReducedMotion() ? 'reduced' : 'normal'}`} />;
  }
  const render = (second: boolean) => (
    <>
      <Probe name="hud" />
      {second ? <Probe name="sheet" /> : null}
    </>
  );
  try {
    await Renderer.act(async () => { tree = Renderer.create(render(false)); });
    await Renderer.act(async () => listeners[0](true));
    await Renderer.act(async () => tree.update(render(true)));
    expect(tree.root.findAllByProps({ testID: 'hud-reduced' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'sheet-reduced' }).length).toBeGreaterThan(0);
    expect(initial).toHaveBeenCalledTimes(1);
    expect(subscription).toHaveBeenCalledTimes(1);
  } finally {
    initial.mockRestore();
    subscription.mockRestore();
  }
});

test('enabling reduced motion shortens an in-flight HUD exit with the same target', async () => {
  const listeners: ((value: boolean) => void)[] = [];
  const initial = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  const accessibility: {
    addEventListener(
      event: 'reduceMotionChanged',
      listener: (enabled: boolean) => void,
    ): { remove(): void };
  } = AccessibilityInfo;
  const subscription = jest.spyOn(accessibility, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    const hud = (visible: boolean) => (
      <SourcePlayerAdjustmentHud visible={visible} type="volume" value={50} />
    );
    await Renderer.act(async () => { tree = Renderer.create(hud(true)); });
    await Renderer.act(async () => { tree.update(hud(false)); });
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      toValue: 0, duration: 200,
    }));
    timing.mockClear();
    await Renderer.act(async () => {
      listeners.forEach(listener => listener(true));
    });
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      toValue: 0, duration: 10,
    }));
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      toValue: 1, duration: 10,
    }));
  } finally {
    timing.mockRestore();
    subscription.mockRestore();
    initial.mockRestore();
  }
});
