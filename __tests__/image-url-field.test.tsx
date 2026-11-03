import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  TextInput,
  Text as MockText,
  View as MockView,
  StyleSheet,
} from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { ImageUrlField } from '@/components/SourceImageUrlField';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { ImageFieldBorderPaint } from '@/components/SourceImageFieldPaint';
import { useSettingsStore } from '@/stores/settings-store';
import { cubic } from '@/theme/source-motion';
const mockMetrics = jest.fn(
  (_text: string, size: number, height: number, _spacing: number) => ({
    width: (66 * size) / 16,
    height: size * height,
  }),
);
let mockReduced = false;
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterLabelMetrics: (...args: [string, number, number, number]) =>
    mockMetrics(...args),
  getFlutterFont: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/SourceImageFieldPaint', () => ({
  ImageFieldBorderPaint: (p: any) => (
    <MockView testID="field-border-paint" {...p} />
  ),
  ImageFieldLabelPaint: (p: any) => (
    <MockView testID="field-label-paint" {...p} />
  ),
}));
let tree: Renderer.ReactTestRenderer | null = null;
const inputRef: any = { current: null },
  change = jest.fn(),
  submit = jest.fn(),
  paste = jest.fn();
function dimensions(scale = 1) {
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: scale },
    screen: { width: 402, height: 874, scale: 3, fontScale: scale },
  });
}
beforeEach(() => {
  dimensions();
  mockReduced = false;
  jest
    .mocked(withTiming)
    .mockReset()
    .mockImplementation((to, _config, done) => {
      done?.(true);
      return to;
    });
  inputRef.current = { focus: jest.fn() };
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  useSettingsStore.getState().reset();
});
async function mount(value = '') {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ImageUrlField
        value={value}
        busy={false}
        onChange={change}
        onSubmit={submit}
        onPaste={paste}
        inputRef={inputRef}
      />,
    );
  });
  await Renderer.act(async () =>
    tree!.root
      .findByProps({ testID: 'image-search-url-field' })
      .props.onLayout({ nativeEvent: { layout: { width: 368 } } }),
  );
  return tree!;
}
const border = () => tree!.root.findByType(ImageFieldBorderPaint).props;
const label = () =>
  tree!.root
    .findAllByProps({ testID: 'image-search-url-label' })
    .map(n => StyleSheet.flatten(n.props.style))
    .find(s => s?.sample)!
    .sample();
test('Source56pt outline has16pt text inset, centered native input and48pt suffix; floating uses the same16pt paragraph scaled75%', async () => {
  const t = await mount();
  const input = t.root.findByType(TextInput),
    style = StyleSheet.flatten(input.props.style);
  expect(style).toMatchObject({
    left: 16,
    right: 52,
    top: 16,
    height: 24,
    lineHeight: 24,
    padding: 0,
    fontSize: 16,
    letterSpacing: 0.5,
  });
  expect(input.props.allowFontScaling).toBe(false);
  expect(mockMetrics).toHaveBeenCalledWith('图片链接', 16, 1, 0.5);
  expect(border().height).toBe(56);
  expect(label()).toMatchObject({
    height: 16,
    transform: [{ translateX: 16 }, { translateY: 20 }, { scale: 1 }],
  });
  await Renderer.act(async () => input.props.onFocus());
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(label()).toMatchObject({
    height: 16,
    transform: [{ translateX: 16 }, { translateY: -5 }, { scale: 0.75 }],
  });
  expect(border().gapExtent.value).toBe(49.5);
  expect(border().stroke.value).toBe(2);
  await Renderer.act(async () => input.props.onBlur());
  expect(label().transform[2]).toEqual({ scale: 1 });
});
test('initial nonempty drafts float immediately; font changes retain input identity and use Source paragraph height, not a second small-text style', async () => {
  const t = await mount('https://example.test/a');
  const input = t.root.findByType(TextInput);
  expect(border().progress.value).toBe(1);
  expect(label().transform[1]).toEqual({ translateY: -5.5 });
  await Renderer.act(async () => dimensions(2));
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(border().height).toBe(80);
  expect(StyleSheet.flatten(input.props.style)).toMatchObject({
    fontSize: 32,
    lineHeight: 48,
    height: 48,
    top: 16,
    letterSpacing: 1,
  });
  expect(label()).toMatchObject({
    height: 32,
    transform: [{ translateX: 16 }, { translateY: -11.5 }, { scale: 0.75 }],
  });
});
test('Source curved animation retains its forward curve on a mid-flight reversal, but uses the flipped curve after fully floating', async () => {
  const t = await mount(),
    input = t.root.findByType(TextInput);
  const timing = jest.mocked(withTiming);
  timing.mockImplementation((to, config) =>
    typeof to === 'number' && config?.duration
      ? to === 1 && config.duration > 20
        ? 0.5
        : to === 0 && config.duration > 20
          ? 0.25
          : to
      : to,
  );
  await Renderer.act(async () => input.props.onFocus());
  expect(border().progress.value).toBeCloseTo(cubic(0.5, 0.4, 0, 0.2, 1));
  expect(border().stroke.value).toBeCloseTo(1 + cubic(0.5, 0.4, 0, 0.2, 1));
  await Renderer.act(async () => input.props.onBlur());
  expect(border().progress.value).toBeCloseTo(cubic(0.25, 0.4, 0, 0.2, 1));
  expect(timing.mock.calls.some(([, c]) => c?.duration === 83.5)).toBe(true);
  // Finish forward, then reverse from the endpoint: a new reverse curve owns it.
  timing.mockImplementation((to, _config, done) => {
    done?.(true);
    return to;
  });
  await Renderer.act(async () => input.props.onFocus());
  timing.mockImplementation((to, config) =>
    to === 0 && config?.duration === 167 ? 0.5 : to,
  );
  await Renderer.act(async () => input.props.onBlur());
  expect(border().progress.value).toBeCloseTo(1 - cubic(0.5, 0.4, 0, 0.2, 1));
});
test('hint fade is20ms, controller reduction is5%, and readOnly blocks typing/paste without recoloring the enabled field', async () => {
  mockReduced = true;
  const t = await mount(),
    input = t.root.findByType(TextInput);
  await Renderer.act(async () => input.props.onFocus());
  expect(
    jest
      .mocked(withTiming)
      .mock.calls.some(
        ([, c]) => c?.duration === 8.35 && c.reduceMotion === 'never',
      ),
  ).toBe(true);
  expect(
    jest.mocked(withTiming).mock.calls.some(([, c]) => c?.duration === 1),
  ).toBe(true);
  const color = Array.from(border().color.value);
  await Renderer.act(async () =>
    t.update(
      <ImageUrlField
        value=""
        busy
        onChange={change}
        onSubmit={submit}
        onPaste={paste}
        inputRef={inputRef}
      />,
    ),
  );
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(input.props.readOnly).toBe(true);
  expect(input.props.caretHidden).toBe(true);
  expect(input.props.showSoftInputOnFocus).toBe(false);
  expect(
    t.root.findAll(
      n =>
        n.props.accessibilityLabel === '粘贴图片链接' &&
        n.props.disabled === true,
    ),
  ).not.toHaveLength(0);
  expect(Array.from(border().color.value)).toEqual(color);
});
test('account outline uses Source4pt corners and subtext slots; disabled cannot be undone by the native readOnly alias', async () => {
  const suffix = jest.fn();
  const props = {
    fieldId: 'token',
    labelText: 'Access Token',
    value: 'saved',
    enabled: false,
    secret: true,
    radius: 4,
    hintText: '',
    helperText: '正在验证…',
    inputRef,
    onChange: change,
    onSubmit: submit,
    onSuffixPress: suffix,
    suffixLabel: '显示授权码',
    suffixIcon: 'visibilityRounded' as const,
    suffixDisabled: false,
  };
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceOutlinedField {...props} />);
  });
  const native = tree!.root.findByType(TextInput);
  expect(native.props).toMatchObject({
    editable: false,
    readOnly: true,
    secureTextEntry: true,
    caretHidden: true,
    keyboardType: 'default',
    returnKeyType: 'done',
  });
  expect(tree!.root.findByType(ImageFieldBorderPaint).props.radius).toBe(4);
  const helper = tree!.root
    .findAllByType(MockText)
    .find(n => n.props.children === '正在验证…')!;
  expect(StyleSheet.flatten(helper.props.style)).toMatchObject({
    marginTop: 4,
    marginHorizontal: 16,
  });
  await Renderer.act(async () =>
    tree!.root
      .findAll(
        n =>
          n.props.accessibilityLabel === '显示授权码' &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress(),
  );
  expect(suffix).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    tree!.update(
      <SourceOutlinedField {...props} enabled errorText="验证失败" />,
    ),
  );
  expect(native.props).toMatchObject({
    editable: true,
    readOnly: false,
    secureTextEntry: true,
  });
  expect(
    tree!.root
      .findAllByType(MockText)
      .find(n => n.props.children === '验证失败')!.props.numberOfLines,
  ).toBe(5);
});
test('server fields without suffix reserve Source16pt end inset and explicit keyboard navigation', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceOutlinedField
        fieldId="server"
        labelText="服务器地址"
        value="https://dav.example"
        hintText="https://example.com/dav/"
        inputRef={inputRef}
        onChange={change}
        onSubmit={submit}
        keyboardType="url"
        returnKeyType="next"
        errorText="invalid"
        errorMaxLines={3}
        radius={4}
      />,
    );
  });
  const native = tree!.root.findByType(TextInput);
  expect(native.props).toMatchObject({
    keyboardType: 'url',
    returnKeyType: 'next',
  });
  expect(StyleSheet.flatten(native.props.style).right).toBe(16);
  expect(
    tree!.root.findAll(
      n =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function',
    ),
  ).toHaveLength(0);
  expect(
    tree!.root
      .findAllByType(MockText)
      .find(n => n.props.children === 'invalid')!.props.numberOfLines,
  ).toBe(3);
  await Renderer.act(async () => native.props.onSubmitEditing());
  expect(submit).toHaveBeenCalled();
});
