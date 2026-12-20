import React from 'react';
import Renderer from 'react-test-renderer';
import { I18nManager, StyleSheet, Text as MockText } from 'react-native';
import { SourceRangeSlider } from '@/components/SourceRangeSlider';
const mockGestures: Record<string, any> = {};
const mockTiming = jest.fn((value: number, _config?: unknown) => value);
let mockReduced = false;
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: (p: any) => p.children,
  Gesture: {
    Pan: () => {
      const g: any = {};
      [
        'activeOffsetX',
        'failOffsetY',
        'runOnJS',
        'onStart',
        'onUpdate',
        'onFinalize',
      ].forEach(k => {
        g[k] = (v: any) => {
          g[k + 'Value'] = v;
          return g;
        };
      });
      mockGestures.pan = g;
      return g;
    },
    Tap: () => {
      const g: any = {};
      [
        'maxDistance',
        'maxDuration',
        'shouldCancelWhenOutside',
        'runOnJS',
        'onBegin',
        'onEnd',
        'onFinalize',
      ].forEach(k => {
        g[k] = (v: any) => {
          g[k + 'Value'] = v;
          return g;
        };
      });
      mockGestures.tap = g;
      return g;
    },
    Race: (...gestures: any[]) => gestures,
  },
}));
jest.mock('react-native-reanimated', () => {
  const R = require('react'),
    RN = require('react-native');
  return {
    __esModule: true,
    default: { View: RN.View },
    Easing: { linear: (t: number) => t },
    ReduceMotion: { Never: 'never' },
    useSharedValue: (value: any) => R.useRef({ value }).current,
    useAnimatedRef: () => R.useRef(null),
    useAnimatedStyle: (fn: any) => fn(),
    withTiming: (v: number, config: unknown) => mockTiming(v, config),
  };
});
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/RangeValueIndicators', () => ({
  RangeValueIndicators: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
let tree: Renderer.ReactTestRenderer | null = null;
const change = jest.fn();
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  change.mockClear();
  mockTiming.mockClear();
  mockReduced = false;
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});
async function mount(start = 7, end = 10, clearTiming = true) {
  jest.useFakeTimers();
  jest.setSystemTime(0);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceRangeSlider
        min={0}
        max={10}
        start={start}
        end={end}
        divisions={20}
        label="评分"
        format={n => n.toFixed(1)}
        onChange={change}
      />,
    );
  });
  await Renderer.act(async () =>
    tree!.root
      .findAll(n => typeof n.props.onLayout === 'function')[0]
      .props.onLayout({ nativeEvent: { layout: { width: 300 } } }),
  );
  if (clearTiming) mockTiming.mockClear();
}
test('RTL mirrors thumb positions and converts taps back to logical values', async () => {
  const originalDirection = I18nManager.isRTL;
  I18nManager.isRTL = true;
  try {
    await mount();
    const thumbX = (label: string) => {
      const thumb = tree!.root.findAllByProps({ accessibilityLabel: label })[0];
      return StyleSheet.flatten(thumb.props.style).transform[0].translateX;
    };
    expect(thumbX('评分下限')).toBeCloseTo(90.4);
    expect(thumbX('评分上限')).toBeCloseTo(16);
    await Renderer.act(async () => {
      mockGestures.tap.onBeginValue({ x: 200 });
      mockGestures.tap.onEndValue({ x: 200 }, true);
    });
    expect(change).toHaveBeenCalledWith(3, 10);
  } finally {
    I18nManager.isRTL = originalDirection;
  }
});

test('quick winning taps use the original down point; losing pan finalize cannot finish the tap', async () => {
  await mount();
  await Renderer.act(async () => {
    mockGestures.tap.onBeginValue({ x: 150 });
    jest.advanceTimersByTime(20);
    mockGestures.pan.onFinalizeValue({}, false);
    mockGestures.tap.onEndValue({ x: 160 }, true);
    mockGestures.tap.onFinalizeValue({}, true);
  });
  expect(change).toHaveBeenLastCalledWith(5, 10);
  expect(change).toHaveBeenCalledTimes(1);
  expect(mockGestures.tap.maxDurationValue).toBe(2_147_483_647);
  // Two forward controllers followed by immediate overlay reversal. The
  // independent label timer reverses at the Source deadline, not at release.
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1, 0]);
  await Renderer.act(async () => jest.advanceTimersByTime(499));
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1, 0]);
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1, 0, 0]);
  const lower = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === '评分下限' &&
      n.props.onAccessibilityAction,
  )[0];
  await Renderer.act(async () =>
    lower.props.onAccessibilityAction({
      nativeEvent: { actionName: 'increment' },
    }),
  );
  expect(change).toHaveBeenLastCalledWith(7.5, 10);
});
test('held press responds at100ms and remains owned until release beyond500ms', async () => {
  await mount();
  await Renderer.act(async () => mockGestures.tap.onBeginValue({ x: 150 }));
  await Renderer.act(async () => jest.advanceTimersByTime(99));
  expect(change).not.toHaveBeenCalled();
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(change).toHaveBeenLastCalledWith(5, 10);
  await Renderer.act(async () => jest.advanceTimersByTime(700));
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1]);
  await Renderer.act(async () => {
    mockGestures.tap.onEndValue({ x: 150 }, true);
    mockGestures.tap.onFinalizeValue({}, true);
  });
  expect(change).toHaveBeenCalledTimes(1);
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1, 0, 0]);
});
test('drag start uses zero delta; an ambiguous directional first update has no minimum-label timer', async () => {
  await mount(5, 5);
  await Renderer.act(async () => {
    mockGestures.tap.onBeginValue({ x: 150 });
    jest.advanceTimersByTime(150);
    mockGestures.pan.onStartValue({ x: 150, translationX: -20 });
    mockGestures.tap.onFinalizeValue({}, false);
  });
  expect(change).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    mockGestures.pan.onUpdateValue({ x: 140 });
    jest.advanceTimersByTime(20);
    mockGestures.pan.onFinalizeValue();
  });
  expect(change).toHaveBeenLastCalledWith(4.5, 5);
  expect(mockTiming.mock.calls.map(c => c[0])).toEqual([1, 1, 0, 0]);
  expect(mockTiming.mock.calls.slice(-2).map(c => c[1])).toEqual([
    expect.objectContaining({ duration: 20 }),
    expect.objectContaining({ duration: 20 }),
  ]);
  await Renderer.act(async () => jest.advanceTimersByTime(500));
  expect(mockTiming).toHaveBeenCalledTimes(4);
});
test('a rejected pending tap and unmount cancel their deadlines; Source tick density is retained', async () => {
  await mount();
  expect(
    tree!.root.findAll(
      n => n.props.testID === 'range-tick' && typeof n.type !== 'function',
    ).length,
  ).toBe(21);
  await Renderer.act(async () => {
    mockGestures.tap.onBeginValue({ x: 150 });
    jest.advanceTimersByTime(50);
    mockGestures.tap.onFinalizeValue({}, false);
    jest.advanceTimersByTime(200);
  });
  expect(change).not.toHaveBeenCalled();
  await Renderer.act(async () => mockGestures.tap.onBeginValue({ x: 150 }));
  await Renderer.act(async () => tree!.unmount());
  tree = null;
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(change).not.toHaveBeenCalled();
});
test('accessibility adjustment at a range boundary leaves the controlled value alone', async () => {
  await mount(0, 10);
  const lower = tree!.root.findAll(
    node => node.props.accessibilityLabel === '评分下限' && node.props.onAccessibilityAction,
  )[0];
  await Renderer.act(async () =>
    lower.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }),
  );
  expect(change).not.toHaveBeenCalled();
});

test('reduced motion keeps the source position timing on both thumbs', async () => {
  mockReduced = true;
  await mount(7, 10, false);
  expect(mockTiming.mock.calls.slice(0, 2).map(call => call[1])).toEqual([
    expect.objectContaining({ duration: 3.75, reduceMotion: 'never' }),
    expect.objectContaining({ duration: 3.75, reduceMotion: 'never' }),
  ]);
});

test('reduce motion uses5% controller duration while preserving the500ms label deadline', async () => {
  mockReduced = true;
  await mount();
  await Renderer.act(async () => {
    mockGestures.tap.onBeginValue({ x: 150 });
    jest.advanceTimersByTime(100);
  });
  expect(mockTiming.mock.calls.map(c => c[1])).toEqual([
    expect.objectContaining({ duration: 5 }),
    expect.objectContaining({ duration: 5 }),
  ]);
  await Renderer.act(async () => {
    jest.advanceTimersByTime(10);
    mockGestures.tap.onEndValue({ x: 150 }, true);
    jest.advanceTimersByTime(489);
  });
  expect(mockTiming).toHaveBeenCalledTimes(3);
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(mockTiming).toHaveBeenCalledTimes(4);
  expect(mockTiming.mock.calls[3][1]).toEqual(
    expect.objectContaining({ duration: 5 }),
  );
});

test('a tap pending through a collapsed range track cannot change the restored layout', async () => {
  await mount();
  const layout = (width: number) => tree!.root
    .findAll(node => typeof node.props.onLayout === 'function')[0]
    .props.onLayout({ nativeEvent: { layout: { width } } });
  await Renderer.act(async () => mockGestures.tap.onBeginValue({ x: 150 }));
  await Renderer.act(async () => { layout(48); });
  await Renderer.act(async () => { layout(300); });
  await Renderer.act(async () => {
    jest.advanceTimersByTime(100);
    mockGestures.tap.onEndValue({}, true);
  });
  expect(change).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    mockGestures.tap.onBeginValue({ x: 150 });
    mockGestures.tap.onEndValue({}, true);
  });
  expect(change).toHaveBeenCalledTimes(1);
});
