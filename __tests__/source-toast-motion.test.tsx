import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Animated,
  Dimensions,
  Keyboard,
  StyleSheet,
  Text as MockText,
} from 'react-native';
import { SourceSnackBarSurface } from '@/components/SourceSnackBar';
import {
  sourceToastActionLayout,
  sourceToastDismissRelease,
  sourceToastFrame,
} from '@/utils/source-toast-layout';
import cases from '../test-support/source-toast/cases.json';
import results from '../test-support/source-toast/results.json';
let mockAccessible = false;
let mockReduced = false;
let mockLabelWidth = 42;
let mockSample: number | undefined;
let mockPan: any;
const mockCompletions: {
  to: number;
  config: { duration: number };
  done?: (finished: boolean) => void;
}[] = [];
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
jest.mock('@/hooks/useAccessibleNavigation', () => ({
  useAccessibleNavigation: () => mockAccessible,
}));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextWidth: () => mockLabelWidth,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 60, left: 0, right: 0, bottom: 34 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: React.PropsWithChildren) => children,
  usePanGesture: (options: unknown) => {
    mockPan = options;
    return options;
  },
}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (callback: (...args: unknown[]) => unknown) => callback,
  withTiming: (
    to: number,
    config: { duration: number },
    done: (finished: boolean) => void,
  ) => {
    mockCompletions.push({ to, config, done });
    return mockSample ?? to;
  },
}));
const rounded = (x: unknown): unknown =>
  typeof x === 'number'
    ? Number(x.toFixed(9))
    : Array.isArray(x)
      ? x.map(rounded)
      : x && typeof x === 'object'
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, rounded(v)]))
        : x;
test('complete installed CurvedAnimation and SnackBar curves match forward/reverse/interrupted and accessible traces', () => {
  for (const [i, row] of cases.entries()) {
    if (row.kind !== 'motion') continue;
    let direction: string | null = null;
    const actual = row.steps!.map(step => {
      direction =
        step.status === 'forward' || step.status === 'reverse'
          ? (direction ?? step.status)
          : null;
      return sourceToastFrame(
        step.value,
        (direction ?? step.status) === 'reverse',
        row.accessible,
      );
    });
    expect({ i, frames: rounded(actual) }).toEqual({
      i,
      frames: rounded(results[i]),
    });
  }
});
test('installed Source action overflow snippet and complete TextButton scaling match360width/scale/label boundary cases', () => {
  for (const [i, row] of cases.entries()) {
    if (row.kind !== 'layout') continue;
    expect({
      i,
      layout: rounded(
        sourceToastActionLayout(
          row.width!,
          row.labelWidth!,
          row.hasAction!,
          row.fontScale!,
        ),
      ),
    }).toEqual({ i, layout: rounded(results[i]) });
  }
});
test('complete original Dismissible release methods match63downward threshold/fling/direction cases', () => {
  for (const [i, row] of cases.entries()) {
    if (row.kind !== 'release') continue;
    expect({
      i,
      release: rounded(
        sourceToastDismissRelease(row.progress!, row.vx!, row.vy!),
      ),
    }).toEqual({ i, release: rounded(results[i]) });
  }
});
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => {
  jest.useFakeTimers();
  mockCompletions.length = 0;
  mockAccessible = false;
  mockReduced = false;
  mockSample = undefined;
  mockLabelWidth = 42;
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const show = async (
  extra: Partial<React.ComponentProps<typeof SourceSnackBarSurface>> = {},
) => {
  const props = {
    message: '在线源不可用，请重新选择播放源',
    onDismiss: jest.fn(),
    onTimeout: jest.fn(),
    ...extra,
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceSnackBarSurface {...props} />);
  });
  await Renderer.act(async () =>
    tree!.root
      .findByProps({ testID: 'source-toast-body' })
      .props.onLayout({ nativeEvent: { layout: { height: 48.02 } } }),
  );
  return props;
};
test('display timeout begins only after native entrance completion and exit retains the request until its250ms reverse callback', async () => {
  const props = await show();
  expect(mockCompletions[0]).toMatchObject({
    to: 1,
    config: { duration: 250 },
  });
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });
  expect(props.onTimeout).not.toHaveBeenCalled();
  await Renderer.act(async () => mockCompletions[0].done?.(true));
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1999);
  });
  expect(props.onTimeout).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  expect(props.onTimeout).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    tree!.update(<SourceSnackBarSurface {...props} hiding />),
  );
  expect(mockCompletions.at(-1)).toMatchObject({
    to: 0,
    config: { duration: 250 },
  });
  expect(props.onDismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => mockCompletions.at(-1)!.done?.(true));
  expect(props.onDismiss).toHaveBeenCalledTimes(1);
});
test('reversing halfway retains the forward height curve and uses only the remaining controller fraction', async () => {
  mockSample = 0.5;
  const props = await show();
  mockSample = 0.4;
  await Renderer.act(async () =>
    tree!.update(<SourceSnackBarSurface {...props} hiding />),
  );
  expect(mockCompletions.at(-1)?.config.duration).toBe(125);
  const styles = tree!.root
    .findAllByProps({ accessibilityLiveRegion: 'polite' })
    .map(n => n.props.style);
  const paint = styles
    .flat()
    .find((s: any) => s?.sample)
    .sample();
  expect(paint.height).toBeCloseTo(
    63.02 * sourceToastFrame(0.4, false).heightFactor,
    9,
  );
  expect(paint.height).toBeLessThan(63.02);
  expect(paint.opacity).toBe(0);
});
test('reduced animations retain the Source5% controller duration; accessible navigation paints full size and removes instantly on hide', async () => {
  mockReduced = true;
  const props = await show();
  expect(mockCompletions[0].config.duration).toBe(12.5);
  mockAccessible = true;
  await Renderer.act(async () =>
    tree!.update(<SourceSnackBarSurface {...props} />),
  );
  const style = tree!.root
    .findAllByProps({ accessibilityLiveRegion: 'polite' })
    .flatMap(n => n.props.style)
    .find((s: any) => s?.sample)
    .sample();
  expect(style).toMatchObject({ height: 63.02, opacity: 1 });
  await Renderer.act(async () =>
    tree!.update(<SourceSnackBarSurface {...props} hiding />),
  );
  expect(props.onDismiss).toHaveBeenCalledTimes(1);
});
test('long action moves below the constrained text; action has40pt paint and48pt tap height and can trigger only once', async () => {
  mockLabelWidth = 300;
  const onAction = jest.fn(),
    props = await show({ actionLabel: '这是很长的动作按钮', onAction });
  const body = tree!.root.findByProps({ testID: 'source-toast-body' });
  expect(
    body.findAll(n => StyleSheet.flatten(n.props.style)?.width === 148.8).length,
  ).toBeGreaterThan(0);
  const button = tree!.root
    .findAllByProps({ accessibilityLabel: '这是很长的动作按钮' })
    .find(n => typeof n.props.onPress === 'function')!;
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({
    minHeight: 48,
    minWidth: 64,
  });
  await Renderer.act(async () => {
    button.props.onPress();
    button.props.onPress();
  });
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(props.onDismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => mockCompletions.at(-1)!.done?.(true));
  expect(props.onDismiss).toHaveBeenCalledTimes(1);
});
test('downward gesture uses the actual measured extent, strict40% threshold and source fling; cancellation restores the bar', async () => {
  const props = await show();
  const timing = jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => ({
      start: done => {
        if (value instanceof Animated.Value && typeof config.toValue === 'number') value.setValue(config.toValue);
        else throw Error('Toast fixture expects a scalar animation');
        done?.({ finished: true });
      },
      stop: () => {},
      reset: () => {},
    }));
  const spring = jest
    .spyOn(Animated, 'spring')
    .mockImplementation((value, config) => ({
      start: done => {
        if (value instanceof Animated.Value && typeof config.toValue === 'number') value.setValue(config.toValue);
        else throw Error('Toast fixture expects a scalar animation');
        done?.({ finished: true });
      },
      stop: () => {},
      reset: () => {},
    }));
  await Renderer.act(async () => {
    mockPan.onActivate({ translationY: 0 });
    mockPan.onUpdate({ translationY: 25.208 });
    mockPan.onDeactivate({ canceled: true, velocityX: 0, velocityY: 900 });
  });
  expect(timing.mock.calls.at(-1)?.[1].toValue).toBe(0);
  expect(props.onDismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    mockPan.onActivate({ translationY: 0 });
    mockPan.onUpdate({ translationY: 1 });
    mockPan.onDeactivate({ canceled: false, velocityX: 0, velocityY: 700 });
  });
  expect(spring.mock.calls.at(-1)?.[1]).toMatchObject({
    toValue: 1.01,
    velocity: 700 / 300,
  });
  expect(props.onDismiss).toHaveBeenCalledTimes(1);
});
test('keyboard overlap raises the complete bar and accessibility dismiss bypasses the exit animation', async () => {
  const listeners: Record<string, (event: any) => void> = {};
  const subscribe = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners[name] = callback;
    return subscribe(name, callback);
  });
  const props = await show();
  await Renderer.act(async () => {
    (listeners.keyboardWillChangeFrame ?? listeners.keyboardDidShow)({
      endCoordinates: { screenY: 600 },
    });
  });
  const outer = tree!.root
    .findAllByProps({ accessibilityLiveRegion: 'polite' })
    .find(n => typeof n.props.onAccessibilityAction === 'function')!;
  expect(StyleSheet.flatten(outer.props.style).bottom).toBe(274);
  await Renderer.act(async () =>
    outer.props.onAccessibilityAction({
      nativeEvent: { actionName: 'dismiss' },
    }),
  );
  expect(props.onDismiss).toHaveBeenCalledTimes(1);
});
