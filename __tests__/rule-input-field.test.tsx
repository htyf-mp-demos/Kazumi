import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  StyleSheet,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { SourceRuleInputField } from '@/components/SourceRuleInputField';
import { SourceRuleFieldPaint } from '@/components/SourceRuleFieldPaint';
import { useSettingsStore } from '@/stores/settings-store';
import { colors } from '@/theme/colors';
import { Easing, withTiming } from 'react-native-reanimated';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/services/flutter-font', () => ({ getFlutterFont: () => null }));
jest.mock('@/components/SourceImageFieldPaint', () => ({
  ImageFieldLabelPaint: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SourceRuleFieldPaint', () => ({
  SourceRuleFieldPaint: (p: any) => <MockView testID="rule-paint" {...p} />,
}));
jest.mock('@/services/source-rule-field-text', () => ({
  measureRuleFieldText: (
    text: string,
    width: number,
    size: number,
    height: number,
  ) => ({
    width: (66 * size) / 16,
    height: size * height * Math.max(1, text.split('\n').length),
    baseline: size * (height === 1 ? 12.5 / 16 : 18 / 16),
  }),
}));
let view: Renderer.ReactTestRenderer | undefined;
const change = jest.fn();
function dimensions(scale = 1) {
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: scale },
    screen: { width: 402, height: 874, scale: 3, fontScale: scale },
  });
}
async function render(value = '', errorText?: string, enabled = true) {
  await Renderer.act(async () => {
    if (view)
      view.update(
        <SourceRuleInputField
          value={value}
          onChange={change}
          errorText={errorText}
          enabled={enabled}
        />,
      );
    else
      view = Renderer.create(
        <SourceRuleInputField
          value={value}
          onChange={change}
          errorText={errorText}
          enabled={enabled}
        />,
      );
  });
  await Renderer.act(async () =>
    view!.root
      .findByProps({ testID: 'rule-import-content-field' })
      .props.onLayout({ nativeEvent: { layout: { width: 264 } } }),
  );
}
const input = () => view!.root.findByType(TextInput),
  paint = () => view!.root.findByType(SourceRuleFieldPaint).props;
const sample = (id: string) =>
  view!.root
    .findAllByProps({ testID: id })
    .map(n => StyleSheet.flatten(n.props.style))
    .find(s => s?.sample)!
    .sample();
beforeEach(() => {
  dimensions();
  jest.clearAllMocks();
  jest.mocked(withTiming).mockImplementation((to, _config, done) => {
    done?.(true);
    return to;
  });
});
afterEach(() => {
  Renderer.act(() => view?.unmount());
  view = undefined;
  useSettingsStore.getState().reset();
});
it('binds four-line baseline label geometry, focus gap and original no-border error state', async () => {
  await render();
  expect(StyleSheet.flatten(input().props.style)).toMatchObject({
    left: 24,
    top: 18,
    width: 216,
    height: 96,
    padding: 0,
    lineHeight: 24,
    letterSpacing: 0.5,
  });
  expect(paint().height).toBe(132);
  expect(paint().stroke.value).toBe(0);
  expect(paint().borderColor.value[3]).toBe(0);
  expect(sample('rule-import-content-label').transform).toEqual([
    { translateX: 24 },
    { translateY: 23.5 },
    { scale: 1 },
  ]);
  await Renderer.act(async () => input().props.onFocus());
  expect(paint().stroke.value).toBe(2);
  expect(sample('rule-import-content-label').transform).toEqual([
    { translateX: 24 },
    { translateY: -5 },
    { scale: 0.75 },
  ]);
  await render('draft', 'bad');
  expect(paint().stroke.value).toBe(0);
  expect(paint().borderColor.value[3]).toBe(0);
  expect(sample('rule-import-content-label').transform).toEqual([
    { translateX: 24 },
    { translateY: -6 },
    { scale: 0.75 },
  ]);
  expect(input().props.cursorColor).toBe(colors.danger);
  expect(JSON.stringify(view!.toJSON())).toContain('bad');
});
it('uses eight-line cap, preserves multiline changes and disables editing/caret while saving', async () => {
  await render('line\n'.repeat(10));
  expect(StyleSheet.flatten(input().props.style).height).toBe(192);
  expect(paint().height).toBe(228);
  expect(input().props.scrollEnabled).toBe(true);
  expect(input().props.submitBehavior).toBe('newline');
  input().props.onChangeText('a\nb');
  expect(change).toHaveBeenCalledWith('a\nb');
  await render('draft', undefined, false);
  expect(input().props).toMatchObject({
    editable: false,
    readOnly: true,
    caretHidden: true,
    showSoftInputOnFocus: false,
  });
  expect(StyleSheet.flatten(input().props.style).color).toBe(
    colors.text + '61',
  );
});
it('scales glyph and preferred-line metrics once while retaining logical padding and original border animation duration', async () => {
  dimensions(2);
  await render('draft');
  expect(input().props.allowFontScaling).toBe(false);
  expect(StyleSheet.flatten(input().props.style)).toMatchObject({
    fontSize: 32,
    lineHeight: 48,
    height: 192,
    left: 24,
    top: 18,
  });
  await Renderer.act(async () => input().props.onFocus());
  expect(paint().height).toBe(228);
  expect(
    jest
      .mocked(withTiming)
      .mock.calls.some(([, config]) => config?.duration === 167),
  ).toBe(true);
});
it('keeps error below the container with four-line limit, source spacing and error appearance/shake timers', async () => {
  await render('draft');
  await render('draft', 'bad\nsecond');
  const error = view!.root.findAllByProps({
    testID: 'rule-import-content-error',
  })[0];
  const style = StyleSheet.flatten(error.props.style);
  expect(style).toMatchObject({
    marginTop: 4,
    marginHorizontal: 24,
    height: 31.92,
  });
  expect(sample('rule-import-content-error')).toMatchObject({
    opacity: 1,
    transform: [{ translateY: 0 }],
  });
  expect(
    view!.root.findAll(
      n => n.props.children === 'bad\nsecond' && n.props.numberOfLines === 4,
    ).length,
  ).toBeGreaterThan(0);
  await render('draft');
  expect(
    view!.root.findAllByProps({ testID: 'rule-import-content-error' }),
  ).toHaveLength(0);
});
it('respects system-font editing, native content measurement and dark-keyboard/hover fill', async () => {
  useSettingsStore.getState().set('useSystemFont', true);
  useSettingsStore.getState().set('themeMode', 'dark');
  await render();
  expect(input().props.keyboardAppearance).toBe('dark');
  expect(StyleSheet.flatten(input().props.style).fontFamily).toBeUndefined();
  await Renderer.act(async () =>
    input().props.onContentSizeChange({
      nativeEvent: { contentSize: { height: 160 } },
    }),
  );
  expect(StyleSheet.flatten(input().props.style).height).toBe(160);
  await Renderer.act(async () =>
    view!.root
      .findByProps({ testID: 'rule-import-content-field' })
      .props.onHoverIn(),
  );
  const base = parseInt(colors.surfaceHighest.slice(1, 3), 16) / 255;
  expect(paint().fillColor.value[0]).toBeCloseTo(
    base * (1 - 10 / 255) + 10 / 255,
    6,
  );
});

it('continues a rapid error hide/show from the existing controller value and remaining duration', async () => {
  await render('draft');
  jest.mocked(withTiming).mockImplementation((to, config) => {
    if (config?.easing === Easing.linear && typeof to === 'number') {
      if (config.duration === 167) return 0.6 as typeof to;
      if (to === 0 && config.duration === 100.2) return 0.3 as typeof to;
    }
    return to;
  });
  await render('draft', 'first');
  expect(sample('rule-import-content-error').opacity).toBe(0.6);
  await render('draft');
  await render('draft', 'second');
  expect(
    jest
      .mocked(withTiming)
      .mock.calls.some(
        ([to, config]) => to === 1 && config?.duration === 116.9,
      ),
  ).toBe(true);
});
