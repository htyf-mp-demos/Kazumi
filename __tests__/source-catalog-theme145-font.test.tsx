import React from 'react';
import Renderer from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';
import { AppText } from '@/components/AppText';
import { FlutterText } from '@/components/FlutterText';
import { SourceAnimatedNativeText } from '@/components/SourceAnimatedTextPaint';
import { useSettingsStore } from '@/stores/settings-store';
let mockFont: object | undefined;
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/button141-skia-mock.cjs'),
);
jest.mock('@/services/flutter-font', () => ({
  getFlutterFont: () => mockFont,
  FLUTTER_FONT_FAMILY: 'MI_Sans_Regular',
}));
let tree: Renderer.ReactTestRenderer;
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  mockFont = undefined;
});
const native = () => tree.root.findAllByType(Text).at(-1)!;
const style = () => StyleSheet.flatten(native().props.style);
it.each([AppText, FlutterText, SourceAnimatedNativeText])(
  'the rendered family override reaches native text without leaking custom props',
  async Component => {
    const Label = Component as React.ComponentType<any>;
    useSettingsStore.getState().set('useSystemFont', true);
    await Renderer.act(async () => {
      tree = Renderer.create(
        <Label
          sourceSystemFont={false}
          animatedColor={{ value: [0.1, 0.2, 0.3, 1] }}
        >
          安装
        </Label>,
      );
    });
    expect(style().fontFamily).toBe('MI_Sans_Regular');
    expect(native().props.sourceSystemFont).toBeUndefined();
    useSettingsStore.getState().set('useSystemFont', false);
    await Renderer.act(async () =>
      tree.update(
        <Label sourceSystemFont animatedColor={{ value: [0.1, 0.2, 0.3, 1] }}>
          安装
        </Label>,
      ),
    );
    expect(style().fontFamily).toBeUndefined();
    expect(native().props.sourceSystemFont).toBeUndefined();
  },
);
it('the controller-selected family chooses matching MiSans paragraph/layout and system fallback branches', async () => {
  mockFont = {};
  useSettingsStore.getState().set('useSystemFont', true);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterText sourceSystemFont={false} style={{ color: '#123456' }}>
        安装
      </FlutterText>,
    );
  });
  Renderer.act(() =>
    native().props.onLayout({
      nativeEvent: { layout: { width: 48, height: 20, x: 0, y: 0 } },
    }),
  );
  expect(tree.root.findAllByType('MockCanvas' as any)).toHaveLength(1);
  expect(style().fontFamily).toBe('MI_Sans_Regular');
  await Renderer.act(async () =>
    tree.update(
      <FlutterText sourceSystemFont style={{ color: '#123456' }}>
        安装
      </FlutterText>,
    ),
  );
  expect(tree.root.findAllByType('MockCanvas' as any)).toHaveLength(0);
  expect(style().fontFamily).toBeUndefined();
  expect(style().color).toBe('#123456');
});
it('the system-family override also reaches native skeleton measurement', async () => {
  mockFont = {};
  useSettingsStore.getState().set('useSystemFont', false);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterText bone sourceSystemFont>
        安装
      </FlutterText>,
    );
  });
  expect(style().fontFamily).toBeUndefined();
  expect(native().props.sourceSystemFont).toBeUndefined();
});
