import React from 'react';
import Renderer from 'react-test-renderer';
import { Dimensions, StyleSheet, Text as MockText } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { SourceRuleOption } from '@/components/SourceRuleOption';
import { useSettingsStore } from '@/stores/settings-store';
import { materialPalette } from '@/theme/colors';
const mockMeasure = jest.fn();
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: 'SourceGlyph' }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/services/source-rule-field-text', () => ({
  measureRuleFieldText: (...args: unknown[]) => mockMeasure(...args),
}));
let view: Renderer.ReactTestRenderer | undefined;
const press = jest.fn();
const get = (id: string) => view!.root.findAllByProps({ testID: id })[0];
const style = (id: string) => StyleSheet.flatten(get(id).props.style);
const sample = (id: string) =>
  view!.root
    .findAllByProps({ testID: id })
    .map(n => StyleSheet.flatten(n.props.style))
    .find(s => s?.sample)!
    .sample();
function dimensions(scale = 1) {
  Dimensions.set({
    window: { width: 1024, height: 768, scale: 3, fontScale: scale },
    screen: { width: 1024, height: 768, scale: 3, fontScale: scale },
  });
}
async function mount(highlight = false) {
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceRuleOption
        icon="repository"
        title="浏览规则仓库"
        subtitle="发现并安装社区规则"
        onPress={press}
        highlight={highlight}
      />,
    );
  });
  await Renderer.act(async () => {
    get('rule-option-repository').props.onLayout({
      nativeEvent: { layout: { width: 400 } },
    });
  });
}
beforeEach(() => {
  jest.clearAllMocks();
  dimensions();
  useSettingsStore.getState().set('themeMode', 'light');
  useSettingsStore.getState().set('useSystemFont', false);
  mockMeasure.mockImplementation((_t, _w, size) => ({
    height: size === 16 ? 24 : 20.02,
    baseline: size === 16 ? 18 : 15,
  }));
});
afterEach(() => {
  Renderer.act(() => view?.unmount());
  view = undefined;
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
it('binds paragraph baselines to M3 16/24 padding, 24/20 icons and bodyLarge/bodyMedium roles', async () => {
  await mount(true);
  expect(style('rule-option-repository').height).toBeCloseTo(72.02);
  expect(style('rule-option-title')).toMatchObject({
    left: 56,
    top: 14,
    width: 284,
  });
  expect(style('rule-option-subtitle')).toMatchObject({
    left: 56,
    top: 38,
    width: 284,
  });
  expect(style('rule-option-leading').left).toBe(16);
  expect(style('rule-option-leading').top).toBeCloseTo(24.01);
  expect(style('rule-option-trailing').left).toBe(356);
  expect(style('rule-option-trailing').top).toBeCloseTo(26.01);
  expect(get('rule-option-title').props.variant).toBe('bodyLarge');
  expect(get('rule-option-subtitle').props.variant).toBe('bodyMedium');
  expect(get('rule-option-title').props.numberOfLines).toBeUndefined();
  expect(mockMeasure).toHaveBeenCalledWith('浏览规则仓库', 284, 16, 1.5, 0.5);
  expect(mockMeasure).toHaveBeenCalledWith(
    '发现并安装社区规则',
    284,
    14,
    1.43,
    0.25,
  );
  const glyphs = view!.root.findAll(n => String(n.type) === 'SourceGlyph');
  expect(glyphs.map(n => [n.props.name, n.props.size])).toEqual([
    ['repository', 24],
    ['arrowRight', 20],
  ]);
  const palette = materialPalette('#4caf50', false);
  expect(
    view!.root.findAll(
      n =>
        StyleSheet.flatten(n.props.style)?.backgroundColor ===
        palette.secondaryContainer,
    ).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => get('rule-option-repository').props.onPress());
  expect(press).toHaveBeenCalledTimes(1);
});
it('keeps wrapped text and enters the Source compact arrangement when enlarged paragraphs no longer fit', async () => {
  dimensions(2);
  mockMeasure.mockImplementation((_t, _w, size) => ({
    height: size === 32 ? 96 : 80.08,
    baseline: size === 32 ? 36 : 30,
  }));
  await mount();
  expect(mockMeasure).toHaveBeenCalledWith('浏览规则仓库', 284, 32, 1.5, 1);
  expect(style('rule-option-repository').height).toBeCloseTo(204.08);
  expect(style('rule-option-title').top).toBe(14);
  expect(style('rule-option-subtitle').top).toBe(110);
  expect(style('rule-option-leading').top).toBeCloseTo(90.04);
});
it('uses native line heights and first baselines when system text metrics are supplied, then discards obsolete width metrics', async () => {
  useSettingsStore.getState().set('useSystemFont', true);
  await mount();
  expect(mockMeasure).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    get('rule-option-title').props.onTextLayout({
      nativeEvent: {
        lines: [
          { y: 0, height: 24, ascender: 18 },
          { y: 24, height: 24, ascender: 18 },
        ],
      },
    });
    get('rule-option-subtitle').props.onTextLayout({
      nativeEvent: {
        lines: [
          { y: 0, height: 20.02, ascender: 15 },
          { y: 20.02, height: 20.02, ascender: 15 },
        ],
      },
    });
  });
  expect(style('rule-option-repository').height).toBeCloseTo(116.04);
  expect(style('rule-option-subtitle').top).toBe(62);
  await Renderer.act(async () =>
    get('rule-option-repository').props.onLayout({
      nativeEvent: { layout: { width: 320 } },
    }),
  );
  expect(style('rule-option-title').width).toBe(204);
  expect(style('rule-option-repository').height).toBeCloseTo(72.02);
});
it('binds separate pressed200ms and hover/focus50ms Source highlights and clears them after release', async () => {
  await mount();
  jest.mocked(withTiming).mockClear();
  await Renderer.act(async () => {
    const option = get('rule-option-repository');
    option.props.onPressIn();
    option.props.onHoverIn();
    option.props.onFocus();
  });
  expect(sample('rule-option-pressed').backgroundColor).toBe('#bcbcbc66');
  expect(sample('rule-option-hover').backgroundColor).toBe('#0000000a');
  expect(sample('rule-option-focus').backgroundColor).toBe('#0000001f');
  expect(
    jest.mocked(withTiming).mock.calls.map(([, c]) => c?.duration),
  ).toEqual([200, 50, 50]);
  await Renderer.act(async () => {
    const option = get('rule-option-repository');
    option.props.onPressOut();
    option.props.onHoverOut();
    option.props.onBlur();
  });
  expect(sample('rule-option-pressed').backgroundColor).toBe('#bcbcbc00');
  expect(sample('rule-option-hover').backgroundColor).toBe('#00000000');
  expect(sample('rule-option-focus').backgroundColor).toBe('#00000000');
});
it.each(['onTouchCancel', 'onPointerCancel'])('clears a canceled press without clearing hover (%s)', async cancel => {
  await mount();
  const option = get('rule-option-repository');
  await Renderer.act(async () => {
    option.props.onHoverIn();
    option.props.onPressIn();
  });
  await Renderer.act(async () => { option.props[cancel](); });
  expect(sample('rule-option-pressed').backgroundColor).toBe('#bcbcbc00');
  expect(sample('rule-option-hover').backgroundColor).toBe('#0000000a');
  expect(press).not.toHaveBeenCalled();
});
it('reverses a partially progressed highlight proportionally while retaining its original alpha until disposed', async () => {
  await mount();
  jest.mocked(withTiming).mockImplementationOnce(() => 0.4);
  await Renderer.act(async () =>
    get('rule-option-repository').props.onPressIn(),
  );
  expect(sample('rule-option-pressed').backgroundColor).toBe('#bcbcbc29');
  jest.mocked(withTiming).mockImplementationOnce(() => 0.4);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeMode', 'dark'),
  );
  expect(sample('rule-option-pressed').backgroundColor).toBe('#cccccc29');
  await Renderer.act(async () =>
    get('rule-option-repository').props.onPressOut(),
  );
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBe(80);
  await Renderer.act(async () =>
    get('rule-option-repository').props.onPressIn(),
  );
  expect(sample('rule-option-pressed').backgroundColor).toBe('#cccccc40');
});
