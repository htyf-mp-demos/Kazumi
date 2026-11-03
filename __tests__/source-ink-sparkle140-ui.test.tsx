import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, Platform } from 'react-native';
import { SourceCatalogRuleAction } from '@/components/SourceCatalogRuleAction';
import { colors } from '@/theme/colors';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import { SourceTickerVisibility } from '@/navigation/source-ticker-visibility';
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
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
  AppIcon: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/theme/colors', () => {
  const p = {
    text: '#1d1b20',
    textSecondary: '#49454f',
    secondaryContainer: '#e8def8',
    onSecondaryContainer: '#1d192b',
    primary: '#6750a4',
  };
  return { colors: p, useThemeColors: () => p };
});
const frames = require('../test-support/catalog-action139-native-mock.cjs'),
  skia = require('../test-support/ink-sparkle140-skia-mock.cjs');
let tree: Renderer.ReactTestRenderer;
const button = () =>
  tree.root
    .findAllByProps({ testID: 'catalog-rule-action' })
    .find(n => typeof n.props.onPress === 'function')!;
const shaders = () =>
  tree.root
    .findAllByProps({ testID: 'sparkle-shader' })
    .filter(n => typeof n.type === 'string');
const uniforms = () => shaders()[0].props.uniforms.value;
const tick = (t: number) => Renderer.act(() => frames.__tick(t));
async function begin() {
  await Renderer.act(async () => {
    button().props.onLayout({
      nativeEvent: { layout: { width: 108, height: 48 } },
    });
    button().props.onPressIn({ nativeEvent: { locationX: 7, locationY: 12 } });
    await Promise.resolve();
  });
}
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy={false}
        onPress={() => {}}
      />,
    );
  });
  await begin();
}
const platformDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
beforeEach(() => {
  jest.useFakeTimers();
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
  Object.assign(colors, { onSecondaryContainer: '#1d192b' });
});
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  jest.clearAllTimers();
  jest.useRealTimers();
  Object.defineProperty(Platform, 'OS', platformDescriptor);
});
it('selects actual Android Shader path with original uniform slots and one shared async compile', async () => {
  await mount();
  expect(shaders()).toHaveLength(1);
  expect(skia.Skia.RuntimeEffect.Make).toHaveBeenCalledTimes(1);
  tick(0);
  tick(30);
  const u = uniforms();
  expect(u.u_color).toEqual([29 / 255, 25 / 255, 43 / 255, 26 / 255]);
  expect(u.u_resolution_scale).toEqual([1 / 108, 1 / 48]);
  expect(u.u_max_radius).toBe((Math.sqrt(108 * 108 + 48 * 48) / 2) * 2.3);
  expect(
    tree.root.findAll(
      n => typeof n.props.animatedProps?.sampleProps === 'function',
    ),
  ).toHaveLength(0);
  await begin();
  expect(shaders()).toHaveLength(2);
  expect(skia.Skia.RuntimeEffect.Make).toHaveBeenCalledTimes(1);
});
it('cancel and confirm leave Android617ms lifetime intact', async () => {
  await mount();
  tick(0);
  tick(25);
  const before = uniforms();
  Renderer.act(() => {
    button().props.onTouchCancel();
    button().props.onPressOut();
    jest.runOnlyPendingTimers();
  });
  tick(100);
  expect(shaders()).toHaveLength(1);
  expect(uniforms().u_composite_1[3]).toBeGreaterThan(before.u_composite_1[3]);
  tick(617);
  expect(shaders()).toHaveLength(1);
  tick(618);
  expect(shaders()).toHaveLength(0);
});
it('retains constructor color/center/target while a live resize changes resolution and noise', async () => {
  await mount();
  tick(0);
  tick(300);
  const before = uniforms();
  Object.assign(colors, { onSecondaryContainer: '#ff0000' });
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="install"
        busy={false}
        onPress={() => {}}
      />,
    ),
  );
  Renderer.act(() =>
    button().props.onLayout({
      nativeEvent: { layout: { width: 208, height: 96 } },
    }),
  );
  const after = uniforms();
  expect(after.u_color).toEqual(before.u_color);
  expect(after.u_center).toEqual(before.u_center);
  expect(after.u_max_radius).toEqual(before.u_max_radius);
  expect(after.u_resolution_scale).toEqual([1 / 208, 1 / 96]);
  expect(after.u_noise_scale).toEqual([2.1 / 208, 2.1 / 96]);
});
it('root transparent popup keeps Sparkle ticking and opaque root mutes/resumes', async () => {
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
            onPress={() => {}}
          />
        </SourceTickerVisibility.Provider>
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(node(true));
  });
  await begin();
  tick(0);
  tick(25);
  const before = uniforms();
  await Renderer.act(async () => tree.update(node(false)));
  tick(300);
  expect(uniforms()).toEqual(before);
  await Renderer.act(async () => tree.update(node(true)));
  tick(600);
  expect(uniforms().u_composite_1[3]).toBe(1);
  tick(618);
  expect(shaders()).toHaveLength(0);
});
it('status replacement/unmount removes Android ink rather than leaving a live shader', async () => {
  await mount();
  tick(0);
  tick(25);
  await Renderer.act(async () =>
    tree.update(
      <SourceCatalogRuleAction
        name="fixture"
        status="installed"
        busy={false}
        onPress={() => {}}
      />,
    ),
  );
  expect(shaders()).toHaveLength(0);
  tick(1000);
  Renderer.act(() => tree.unmount());
  tick(2000);
  expect(frames.__frames.size).toBe(0);
});
