import React from 'react';
import Renderer from 'react-test-renderer';
import { StyleSheet, View as MockView } from 'react-native';
import { SearchIconButton } from '@/components/SearchWidgets';

const mockBegin = jest.fn(),
  mockConfirm = jest.fn(),
  mockCancel = jest.fn();
const mockResize = jest.fn(),
  mockUpdateColor = jest.fn();
const mockHighlights = jest.fn();
jest.mock('react-native-reanimated', () =>
  require('../test-support/tooltip178-native-mock.cjs'),
);
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: MockView,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/NetworkImage', () => ({ NetworkImage: MockView }));
jest.mock('@/theme/colors', () => {
  const palette = {
    text: '#1d1b20',
    textSecondary: '#49454f',
    primary: '#6750a4',
  };
  return { colors: palette, useThemeColors: () => palette };
});
jest.mock('@/components/AppIcon', () => ({
  AppIcon: (p: any) => <MockView testID="observed-icon" {...p} />,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: mockBegin,
    confirm: mockConfirm,
    cancel: mockCancel,
    resize: mockResize,
    updateColor: mockUpdateColor,
    layer: <MockView testID="observed-ink" />,
  }),
}));
jest.mock('@/hooks/useSourceButtonMotion', () => ({
  useSourceButtonMotion: (color: string) => ({
    icon: { value: color },
    style: {},
    enabled: true,
  }),
}));
jest.mock('@/components/SourceRuleOption', () => ({
  useSourceTileHighlight: (...args: any[]) => {
    mockHighlights(...args);
    return {};
  },
}));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextHeight: () => undefined,
}));
const cases = require('../test-support/source-icon175/cases.json');
const source = require('../test-support/source-icon175/source-results.json');
const reference = source.find((r: any) => r.id === 'palette0-state0');
let tree: Renderer.ReactTestRenderer;
const press = jest.fn();
const control = () =>
  tree.root.findAll(
    n =>
      n.props.accessibilityLabel === '搜索' &&
      typeof n.props.onPress === 'function',
  )[0];
const material = () =>
  tree.root.findAllByProps({ testID: 'source-icon-material' })[0];
const icon = () => tree.root.findAllByProps({ testID: 'observed-icon' })[0];
async function mount(disabled = false) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SearchIconButton
        label="搜索"
        icon="search"
        onPress={press}
        disabled={disabled}
      />,
    );
  });
}
function layout() {
  Renderer.act(() =>
    material().props.onLayout({
      nativeEvent: { layout: { x: 4, y: 4, width: 40, height: 40 } },
    }),
  );
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('search uses the original40pt Material inside48pt input padding and keeps the icon separate from ink', async () => {
  await mount();
  expect([
    StyleSheet.flatten(control().props.style).width,
    StyleSheet.flatten(control().props.style).height,
  ]).toEqual(reference.tapSize);
  expect(material()).toBeDefined();
  expect([material().props.style.width, material().props.style.height]).toEqual(
    reference.minimum,
  );
  expect(material().props.pointerEvents).toBe('none');
  expect(icon().props.size).toBe(reference.iconSize);
  expect(icon().props.color).toBe(reference.foreground);
  expect(tree.root.findAllByProps({ testID: 'observed-ink' })).not.toHaveLength(
    0,
  );
});

test('padding taps redirect to center while actual inner taps retain their relative point; cancellation never searches', async () => {
  await mount();
  layout();
  expect(mockResize).toHaveBeenLastCalledWith(reference.minimum);
  for (let i = 0; i < cases[0].points.length; i++) {
    const [locationX, locationY] = cases[0].points[i];
    Renderer.act(() =>
      control().props.onPressIn({ nativeEvent: { locationX, locationY } }),
    );
    expect(mockBegin).toHaveBeenLastCalledWith(
      reference.positions[i],
      reference.minimum,
      '#49454f',
      26,
    );
    Renderer.act(() => control().props.onTouchCancel());
  }
  expect(press).not.toHaveBeenCalled();
  expect(mockCancel).toHaveBeenCalledTimes(cases[0].points.length);
});

test('pointer press confirms its own splash; focus activation begins atcenter and keeps the pressed state100ms', async () => {
  await mount();
  layout();
  Renderer.act(() =>
    control().props.onPressIn({
      nativeEvent: { locationX: 12, locationY: 16 },
    }),
  );
  Renderer.act(() => {
    control().props.onPressOut();
    control().props.onPress();
  });
  expect(mockBegin).toHaveBeenCalledTimes(1);
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(press).toHaveBeenCalledTimes(1);
  Renderer.act(() => jest.runOnlyPendingTimers());
  expect(mockCancel).not.toHaveBeenCalled();
  Renderer.act(() => control().props.onPress());
  expect(mockBegin).toHaveBeenLastCalledWith([20, 20], [40, 40], '#49454f', 26);
  expect(press).toHaveBeenCalledTimes(2);
  expect(
    mockHighlights.mock.calls.some(
      ([active, alpha, duration]) => active && alpha === 26 && duration === 200,
    ),
  ).toBe(true);
  Renderer.act(() => jest.advanceTimersByTime(100));
});

test('hover/focus colors use onSurfaceVariant and independent50ms highlight owners; disabled blocks all activation', async () => {
  await mount();
  layout();
  Renderer.act(() => control().props.onHoverIn());
  expect(
    mockHighlights.mock.calls.some(
      ([active, alpha, duration, rgb]) =>
        active && alpha === 20 && duration === 50 && rgb === '#49454f',
    ),
  ).toBe(true);
  Renderer.act(() => control().props.onFocus());
  Renderer.act(() => control().props.onHoverOut());
  expect(
    mockHighlights.mock.calls.some(
      ([active, alpha, duration, rgb]) =>
        active && alpha === 26 && duration === 50 && rgb === '#49454f',
    ),
  ).toBe(true);
  await Renderer.act(async () =>
    tree.update(
      <SearchIconButton label="搜索" icon="search" onPress={press} disabled />,
    ),
  );
  const disabledSource = source.find((r: any) => r.id === 'palette0-state1');
  expect(icon().props.color).toBe(disabledSource.foreground);
  Renderer.act(() => {
    control().props.onPressIn({
      nativeEvent: { locationX: 20, locationY: 20 },
    });
    control().props.onPress();
  });
  expect(press).not.toHaveBeenCalled();
  expect(mockBegin).not.toHaveBeenCalled();
  expect(control().props.focusable).toBe(false);
});
