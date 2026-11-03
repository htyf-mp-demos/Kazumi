import React from 'react';
import Renderer from 'react-test-renderer';
import { Text, View, StyleSheet } from 'react-native';
import Motion from 'react-native-reanimated';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import { SourceTickerVisibility } from '@/navigation/source-ticker-visibility';
import { useSourceButtonMotion } from '@/hooks/useSourceButtonMotion';
import { useSourceButtonBackground } from '@/hooks/useSourceButtonBackground';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { materialIconPaths } from '@/content/material-icons';
let mockReduced = false,
  mockSystem = false,
  mockFont: object | undefined = {};
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
jest.mock('@/stores/settings-store', () => ({
  useSettingsStore: (select: any) =>
    select({ settings: { useSystemFont: mockSystem } }),
}));
jest.mock('@/services/flutter-font', () => ({
  getFlutterFont: () => mockFont,
  FLUTTER_FONT_FAMILY: 'SourceTestFont',
}));
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/button141-skia-mock.cjs'),
);
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'MockSvg',
  Path: 'MockPath',
}));
const frames = require('../test-support/catalog-action139-native-mock.cjs');
const skia = require('../test-support/button141-skia-mock.cjs');
let tree: Renderer.ReactTestRenderer;
const tick = (t: number) => Renderer.act(() => frames.__tick(t));
async function mount(node: React.ReactElement) {
  await Renderer.act(async () => {
    tree = Renderer.create(node);
  });
}
async function update(node: React.ReactElement) {
  await Renderer.act(async () => tree.update(node));
}
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
  mockReduced = false;
  mockSystem = false;
  mockFont = {};
  skia.__paragraphs.length = 0;
});
function MotionProbe({
  color = '#1d192bff',
  elevation = 0,
  textToken = '0',
  iconToken = '0',
}) {
  const m = useSourceButtonMotion(color, elevation, textToken, iconToken);
  return <Motion.View testID="motion" {...m} />;
}
const motion = () => tree.root.findByProps({ testID: 'motion' }).props;
it('binds independent text/icon controllers, linear float colors and curved elevation through actual hook', async () => {
  await mount(<MotionProbe />);
  await update(<MotionProbe color="#1d1b2061" elevation={1} />);
  tick(0);
  tick(50);
  expect(motion().text.value[3]).toBeCloseTo(1 + (97 / 255 - 1) / 4, 12);
  expect(motion().style.sample().elevation).toBeGreaterThan(0.2);
  await update(<MotionProbe color="#1d1b2061" elevation={1} iconToken="1" />);
  tick(50);
  tick(100);
  expect(motion().text.value[3]).toBeCloseTo(1 + (97 / 255 - 1) / 2, 12);
  expect(motion().icon.value[3]).toBeGreaterThan(motion().text.value[3]);
  tick(251);
  expect(motion().icon.value[3]).toBe(97 / 255);
});
it('reduced motion uses ten milliseconds for a new transition and leaves a running simulation intact', async () => {
  await mount(<MotionProbe />);
  await update(<MotionProbe color="#1d1b2061" />);
  tick(0);
  tick(50);
  mockReduced = true;
  await update(<MotionProbe color="#1d1b2061" />);
  tick(100);
  expect(motion().text.value[3]).toBeCloseTo(1 + (97 / 255 - 1) / 2, 12);
  await update(<MotionProbe />);
  tick(100);
  tick(105);
  expect(motion().text.value[3]).toBeCloseTo(
    (1 + (97 / 255 - 1) / 2 + 1) / 2,
    12,
  );
  tick(111);
  expect(motion().text.value[3]).toBe(1);
});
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
const wrap = (node: React.ReactElement, enabled: boolean) => (
  <NavigationContext.Provider value={nav}>
    <NavigationRouteContext.Provider value={{ key: 'card', name: 'Rules' }}>
      <SourceTickerVisibility.Provider value={{ enabled, rootKey: 'root' }}>
        {node}
      </SourceTickerVisibility.Provider>
    </NavigationRouteContext.Provider>
  </NavigationContext.Provider>
);
it('transparent root popups tick and opaque visibility freezes, then resumes elapsed motion', async () => {
  await mount(wrap(<MotionProbe />, true));
  await update(wrap(<MotionProbe color="#1d1b2061" />, true));
  tick(0);
  tick(50);
  const before = motion().text.value;
  await update(wrap(<MotionProbe color="#1d1b2061" />, false));
  tick(100);
  expect(motion().text.value).toEqual(before);
  await update(wrap(<MotionProbe color="#1d1b2061" />, true));
  tick(150);
  expect(motion().text.value[3]).toBeLessThan(before[3]);
});
function BackgroundProbe({
  elevation = 1,
  color = '#e8def8ff',
  enabled = true,
  build = 0,
  incidental = 0,
}) {
  const background = useSourceButtonBackground(elevation, color, enabled, [
    build,
  ]);
  return (
    <View
      testID="background"
      style={{ backgroundColor: background }}
      accessibilityLabel={String(incidental)}
    />
  );
}
const background = () =>
  tree.root.findByProps({ testID: 'background' }).props.style.backgroundColor;
it('keeps held opaque background through incidental/reduced publications, then rebuilds strictly after200ms', async () => {
  await mount(<BackgroundProbe />);
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={1} />);
  tick(0);
  tick(50);
  mockReduced = true;
  await update(
    <BackgroundProbe
      elevation={0}
      color="#1d1b201f"
      build={1}
      incidental={1}
    />,
  );
  expect(background()).toBe('#e8def8ff');
  tick(200);
  expect(background()).toBe('#e8def8ff');
  tick(201);
  expect(background()).toBe('#1d1b201f');
});
it('an actual Source-equivalent intervening build releases a background hold early', async () => {
  await mount(<BackgroundProbe />);
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={1} />);
  tick(0);
  tick(50);
  expect(background()).toBe('#e8def8ff');
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={2} />);
  expect(background()).toBe('#1d1b201f');
});
it('background completion respects ticker visibility and reduced five-percent duration', async () => {
  mockReduced = true;
  await mount(<BackgroundProbe />);
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={1} />);
  tick(0);
  tick(5);
  await update(
    <BackgroundProbe
      elevation={0}
      color="#1d1b201f"
      build={1}
      enabled={false}
    />,
  );
  tick(11);
  expect(background()).toBe('#e8def8ff');
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={1} />);
  tick(12);
  expect(background()).toBe('#1d1b201f');
});
it('unmount removes the completion callback before its pending background rebuild', async () => {
  await mount(<BackgroundProbe />);
  await update(<BackgroundProbe elevation={0} color="#1d1b201f" build={1} />);
  tick(0);
  Renderer.act(() => tree.unmount());
  tick(201);
  expect(frames.__frames.size).toBe(0);
});
it('actual SVG icon retains the original path and publishes shared native fill independently of React', async () => {
  const color = { value: [0.1, 0.2, 0.3, 1] };
  await mount(
    <AppIcon name="download" size={18} animatedColor={color as any} />,
  );
  const path = tree.root.findByType('MockPath' as any),
    svg = tree.root.findByType('MockSvg' as any);
  expect(path.props.d).toBe(materialIconPaths.download);
  expect(svg.props.viewBox).toBe('0 0 24 24');
  expect(path.props.animatedProps.sampleProps()).toEqual({ fill: '#1a334dff' });
  color.value = [0.2, 0.4, 0.6, 0.5];
  expect(path.props.animatedProps.sampleProps()).toEqual({ fill: '#33669980' });
  expect(svg.props.accessible).toBe(false);
});
it.each(['system', 'missing-font', 'selectable'])(
  'actual FlutterText fallback animates its native text without leaking a shared prop: %s',
  async kind => {
    if (kind === 'system') mockSystem = true;
    if (kind === 'missing-font') mockFont = undefined;
    const color = { value: [0.1, 0.2, 0.3, 1] };
    await mount(
      <FlutterText
        testID="label"
        selectable={kind === 'selectable'}
        animatedColor={color as any}
        style={{ fontSize: 14 }}
      >
        安装
      </FlutterText>,
    );
    const text = tree.root.findAllByType(Text)[0];
    expect(text.props.animatedColor).toBeUndefined();
    expect(text.props.children).toBe('安装');
    expect(text.props.style.at(-1).sample()).toEqual({ color: '#1a334dff' });
    color.value = [0.2, 0.4, 0.6, 0.5];
    expect(text.props.style.at(-1).sample()).toEqual({ color: '#33669980' });
    expect(StyleSheet.flatten(text.props.style).fontFamily).toBe(
      kind === 'system' ? undefined : 'MI_Sans_Regular',
    );
  },
);
it('actual FlutterText uses Source-encoded live-colored paragraphs with unchanged geometry and no per-frame React layout build', async () => {
  const color = { value: [0.1, 0.2, 0.3, 1] };
  await mount(
    <FlutterText animatedColor={color as any} variant="labelLarge" intrinsic>
      安装
    </FlutterText>,
  );
  const text = tree.root.findAllByType(Text)[0];
  Renderer.act(() =>
    text.props.onLayout({ nativeEvent: { layout: { width: 40, height: 20 } } }),
  );
  const draw = tree.root.findByType('MockParagraph' as any),
    before = skia.__paragraphs.length;
  const a = draw.props.paragraph.value;
  expect(a.text).toBe('安装');
  expect([...a.style.textStyle.color]).toEqual([
    ...new Float32Array(color.value.map(v => Math.round(v * 255) / 255)),
  ]);
  color.value = [0.25, 0.5, 0.75, 0.5];
  const b = draw.props.paragraph.value;
  expect([...b.style.textStyle.color]).toEqual([
    ...new Float32Array(color.value.map(v => Math.round(v * 255) / 255)),
  ]);
  expect(skia.__paragraphs.length).toBe(before + 2);
  expect(draw.props.width).toBe(40);
  expect(b.style.textStyle.fontSize).toBe(a.style.textStyle.fontSize);
  expect(StyleSheet.flatten(text.props.style).color).toBe('transparent');
});
it('normal and skeleton FlutterText keep their existing paint paths without an animated paragraph', async () => {
  const color = { value: [0.1, 0.2, 0.3, 1] };
  await mount(
    <FlutterText bone animatedColor={color as any}>
      安装
    </FlutterText>,
  );
  let text = tree.root.findAllByType(Text)[0];
  Renderer.act(() =>
    text.props.onLayout({ nativeEvent: { layout: { width: 40, height: 20 } } }),
  );
  expect(
    tree.root.findAllByType('MockRoundedRect' as any).length,
  ).toBeGreaterThan(0);
  expect(tree.root.findAllByType('MockParagraph' as any)).toHaveLength(0);
  await update(<FlutterText style={{ color: '#123456' }}>安装</FlutterText>);
  text = tree.root.findAllByType(Text)[0];
  Renderer.act(() =>
    text.props.onLayout({ nativeEvent: { layout: { width: 40, height: 20 } } }),
  );
  expect(
    tree.root.findByType('MockParagraph' as any).props.paragraph.style.textStyle
      .color,
  ).toBe('#123456');
});
it('paragraph and native fallback share Source rounded text bytes while the shared controller value remains raw', async () => {
  const color = { value: [0.1, 0.2, 0.3, 0.4] };
  await mount(<FlutterText animatedColor={color as any}>安装</FlutterText>);
  const text = tree.root.findAllByType(Text)[0];
  Renderer.act(() =>
    text.props.onLayout({ nativeEvent: { layout: { width: 40, height: 20 } } }),
  );
  const paragraph = tree.root.findByType('MockParagraph' as any).props.paragraph
    .value;
  const bytes = [...paragraph.style.textStyle.color].map((v: any) =>
    Math.trunc(Math.fround(v * 255)),
  );
  expect(bytes).toEqual([26, 51, 77, 102]);
  expect(color.value).toEqual([0.1, 0.2, 0.3, 0.4]);
  mockSystem = true;
  await update(<FlutterText animatedColor={color as any}>安装</FlutterText>);
  const native = tree.root.findAllByType(Text)[0];
  expect(native.props.style.at(-1).sample()).toEqual({ color: '#1a334d66' });
  expect(color.value).toEqual([0.1, 0.2, 0.3, 0.4]);
});
