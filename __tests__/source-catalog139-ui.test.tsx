import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, Text, StyleSheet } from 'react-native';
import { SourceCatalogRuleAction } from '@/components/SourceCatalogRuleAction';
import { colors } from '@/theme/colors';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import { SourceTickerVisibility } from '@/navigation/source-ticker-visibility';
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'MockSvg',
  Circle: 'MockCircle',
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({
  AppIcon: (p: any) => <MockView testID="action-icon" {...p} />,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => (
    <MockView testID="shape-loader" {...p} />
  ),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/theme/colors', () => {
  const palette = {
    text: '#1d1b20',
    textSecondary: '#49454f',
    secondaryContainer: '#e8def8',
    onSecondaryContainer: '#1d192b',
    primary: '#6750a4',
  };
  return { colors: palette, useThemeColors: () => palette };
});
const frames = require('../test-support/catalog-action139-native-mock.cjs');
const references = require('../test-support/source-catalog139/results.json');
const cases: {
  id: string;
  kind: string;
  palette: object;
  status: 'install' | 'update' | 'installed';
  busy: boolean;
}[] = require('../test-support/source-catalog139/cases.json');
let tree: Renderer.ReactTestRenderer;
const press = jest.fn();
const button = () =>
  tree.root
    .findAllByProps({ testID: 'catalog-rule-action' })
    .find(n => typeof n.props.onPress === 'function')!;
const sample = (id: string) =>
  tree.root.findAllByProps({ testID: id })[0].props.style[1].sample();
const circles = () =>
  tree.root
    .findAll(n => typeof n.props.animatedProps?.sampleProps === 'function')
    .map(n => n.props.animatedProps.sampleProps());
async function mount(
  status: 'install' | 'update' | 'installed' = 'install',
  busy = false,
) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCatalogRuleAction
        name="fixture"
        status={status}
        busy={busy}
        onPress={press}
      />,
    );
  });
}
const layout = () =>
  Renderer.act(() =>
    button().props.onLayout({
      nativeEvent: { layout: { width: 108, height: 48 } },
    }),
  );
const down = () =>
  Renderer.act(() =>
    button().props.onPressIn({ nativeEvent: { locationX: 7, locationY: 12 } }),
  );
const tick = (time: number) => Renderer.act(() => frames.__tick(time));
beforeEach(() => {
  jest.useFakeTimers();
  press.mockClear();
  Object.assign(colors, {
    text: '#1d1b20',
    textSecondary: '#49454f',
    secondaryContainer: '#e8def8',
    onSecondaryContainer: '#1d192b',
  });
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  jest.clearAllTimers();
  jest.useRealTimers();
});
it.each(cases.filter(c => c.kind === 'action'))(
  'renders actual Source action constructor contract: $id',
  async c => {
    Object.assign(colors, c.palette);
    await mount(c.status, c.busy);
    const expected = references.find((r: any) => r.id === c.id).tree;
    const row = expected.child.children;
    expect(
      tree.root
        .findAllByType(Text)
        .some(n => n.props.children === row[2].label),
    ).toBe(true);
    if (expected.type === 'padding') {
      const installed = tree.root.findAllByProps({
        testID: 'catalog-installed',
      })[0];
      expect(installed.props.style.paddingHorizontal).toBe(expected.padding[0]);
      expect(installed.props.style.paddingVertical).toBe(expected.padding[1]);
      expect(
        tree.root.findAllByProps({ testID: 'action-icon' })[0].props.color +
          'ff',
      ).toBe(row[0].color);
      expect(
        tree.root.findAllByProps({ testID: 'catalog-rule-action' }),
      ).toHaveLength(0);
    } else {
      const b = button(),
        style = StyleSheet.flatten(b.props.style);
      expect([style.minWidth, style.minHeight]).toEqual(expected.style.minimum);
      expect(style.paddingHorizontal).toBe(expected.style.padding[0]);
      expect(style.gap).toBe(row[1].width);
      expect(b.props.disabled).toBe(!expected.enabled);
      expect(b.props.accessibilityState).toEqual({
        disabled: c.busy,
        busy: c.busy,
      });
      if (c.busy) {
        const loader = tree.root.findAllByProps({ testID: 'shape-loader' })[0];
        expect(loader.props.size).toBe(row[0].size);
        expect(loader.props.color).toBe(colors.primary);
      } else
        expect(
          tree.root.findAllByProps({ testID: 'action-icon' })[0].props.name,
        ).toBe(row[0].name);
    }
  },
);
it('preserves foreground/background opacity while press starts ink, then confirms after RN press-out', async () => {
  await mount();
  layout();
  const before = StyleSheet.flatten(button().props.style);
  down();
  expect(StyleSheet.flatten(button().props.style)).toMatchObject({
    backgroundColor: before.backgroundColor,
  });
  expect(StyleSheet.flatten(button().props.style).opacity).toBeUndefined();
  expect(sample('catalog-action-pressed').backgroundColor).toBe(
    colors.onSecondaryContainer + '1a',
  );
  tick(0);
  tick(25);
  expect(circles()[0].opacity).toBeGreaterThan(0);
  Renderer.act(() => {
    button().props.onPressOut();
    button().props.onPress();
    jest.runOnlyPendingTimers();
  });
  expect(press).toHaveBeenCalledTimes(1);
  tick(25);
  tick(401);
  expect(circles()).toHaveLength(0);
});
it('cancel suppresses activation and retires the current splash', async () => {
  await mount();
  layout();
  down();
  tick(0);
  tick(25);
  Renderer.act(() => {
    button().props.onTouchCancel();
    button().props.onPressOut();
    jest.runOnlyPendingTimers();
  });
  tick(25);
  tick(101);
  expect(press).not.toHaveBeenCalled();
  expect(circles()).toHaveLength(0);
});
it('hover and focus have independent highlights, and disabled state removes hover and blocks activation', async () => {
  await mount();
  layout();
  Renderer.act(() => {
    button().props.onHoverIn();
    button().props.onFocus();
  });
  expect(sample('catalog-action-hover').backgroundColor).toBe(
    colors.onSecondaryContainer + '14',
  );
  expect(sample('catalog-action-focus').backgroundColor).toBe(
    colors.onSecondaryContainer + '1a',
  );
  expect(StyleSheet.flatten(button().props.style).elevation).toBe(1);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy
        onPress={press}
      />,
    ),
  );
  expect(
    tree.root.findAllByProps({ testID: 'catalog-action-hover' }),
  ).toHaveLength(0);
  Renderer.act(() => button().props.onPress());
  expect(press).not.toHaveBeenCalled();
  expect(StyleSheet.flatten(button().props.style).backgroundColor).toBe(
    colors.secondaryContainer,
  );
  tick(0);
  tick(201);
  expect(StyleSheet.flatten(button().props.style)).toMatchObject({
    backgroundColor: colors.text + '1f',
    elevation: 0,
  });
});
it('keyboard adapter starts at center and retains the pressed highlight for Source100ms', async () => {
  await mount();
  layout();
  Renderer.act(() => button().props.onPress());
  expect(press).toHaveBeenCalledTimes(1);
  expect(sample('catalog-action-pressed').backgroundColor).toBe(
    colors.onSecondaryContainer + '1a',
  );
  tick(0);
  tick(25);
  expect(circles()[0]).toMatchObject({ cx: 54, cy: 24 });
  Renderer.act(() => jest.advanceTimersByTime(99));
  expect(sample('catalog-action-pressed').backgroundColor).toBe(
    colors.onSecondaryContainer + '1a',
  );
  Renderer.act(() => jest.advanceTimersByTime(1));
  expect(sample('catalog-action-pressed').backgroundColor).toBe(
    colors.onSecondaryContainer + '00',
  );
});
it('transparent popup keeps ticking while opaque root visibility mutes/resumes the actual hook', async () => {
  const nav: any = {
    isFocused: () => false,
    addListener: () => () => {},
    getState: () => ({
      key: 'root',
      index: 1,
      routes: [{ key: 'card' }, { key: 'popup' }],
    }),
    getParent: () => undefined,
  };
  const node = (enabled: boolean) => (
    <NavigationContext.Provider value={nav}>
      <NavigationRouteContext.Provider value={{ key: 'card', name: 'Rules' }}>
        <SourceTickerVisibility.Provider value={{ enabled, rootKey: 'root' }}>
          <SourceCatalogRuleAction
            name="fixture"
            status="install"
            busy={false}
            onPress={press}
          />
        </SourceTickerVisibility.Provider>
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(node(true));
  });
  layout();
  down();
  tick(0);
  tick(25);
  const before = circles()[0];
  await Renderer.act(async () => tree.update(node(false)));
  tick(50);
  expect(circles()[0]).toEqual(before);
  await Renderer.act(async () => tree.update(node(true)));
  tick(100);
  expect(circles()[0].r).toBeGreaterThan(before.r);
});
it('status replacement and unmount dispose ink and pending press timers', async () => {
  await mount();
  layout();
  down();
  tick(0);
  tick(25);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="installed"
        busy={false}
        onPress={press}
      />,
    ),
  );
  expect(circles()).toHaveLength(0);
  tick(1000);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy={false}
        onPress={press}
      />,
    ),
  );
  layout();
  down();
  Renderer.act(() => button().props.onPressOut());
  Renderer.act(() => tree.unmount());
  Renderer.act(() => jest.runOnlyPendingTimers());
  expect(press).not.toHaveBeenCalled();
});
it('binds live foreground colors to the actual catalog label and icon, with an independent primary loader', async () => {
  await mount();
  const label = () =>
    tree.root
      .findAllByType(Text)
      .find(n => n.props.children === '安装中' || n.props.children === '安装')!;
  const start = label().props.animatedColor.value;
  const oldIcon = tree.root.findAllByProps({ testID: 'action-icon' })[0].props
    .animatedColor;
  expect(oldIcon.value).toEqual(start);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy
        onPress={press}
      />,
    ),
  );
  expect(label().props.animatedColor.value).toEqual(start);
  expect(
    tree.root.findAllByProps({ testID: 'shape-loader' })[0].props.color,
  ).toBe(colors.primary);
  tick(0);
  tick(100);
  expect(label().props.animatedColor.value[3]).toBeCloseTo(
    (1 + 97 / 255) / 2,
    12,
  );
  expect(tree.root.findAllByProps({ testID: 'action-icon' })).toHaveLength(0);
  tick(201);
  expect(label().props.animatedColor.value[3]).toBe(97 / 255);
});
it('installed replacement destroys button color controllers and a fresh button starts at its endpoint', async () => {
  await mount();
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy
        onPress={press}
      />,
    ),
  );
  tick(0);
  tick(50);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="installed"
        busy={false}
        onPress={press}
      />,
    ),
  );
  expect(frames.__frames.size).toBe(0);
  const installed = tree.root
    .findAllByType(Text)
    .find(n => n.props.children === '已安装')!;
  expect(installed.props.animatedColor).toBeUndefined();
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy={false}
        onPress={press}
      />,
    ),
  );
  const label = tree.root
    .findAllByType(Text)
    .find(n => n.props.children === '安装')!;
  expect(label.props.animatedColor.value[3]).toBe(1);
  expect(label.props.animatedColor.value.slice(0, 3)).toEqual([
    29 / 255,
    25 / 255,
    43 / 255,
  ]);
});
