import Renderer from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';
import { FlutterLabel } from '@/components/FlutterLabel';
import { FlutterText } from '@/components/FlutterText';
import { useSettingsStore } from '@/stores/settings-store';

jest.mock('@/services/flutter-font', () => ({
  FLUTTER_FONT_FAMILY: 'KazumiMiSans',
  getFlutterFont: () => ({}),
  measureFlutterTextWidth: (text: string) => text.length * 10.25,
}));
jest.mock('@shopify/react-native-skia', () => ({
  TextAlign: { Left: 0 },
  Canvas: ({ children }: any) => children,
  Paragraph: () => null,
  Skia: {
    Color: (color: string) => color,
    ParagraphBuilder: {
      Make: () => ({
        addText: (text: string) => ({
          build: () => ({
            layout: jest.fn(),
            getHeight: () => 20,
            getMaxIntrinsicWidth: () => text.length * 10.25,
            getLongestLine: () => text.length * 10.25,
          }),
        }),
      }),
    },
  },
}));
let tree: Renderer.ReactTestRenderer;
const paragraph = () =>
  tree.root.findAllByType(require('@shopify/react-native-skia').Paragraph);
const native = () => tree.root.findByType(Text).props;
const color = () => StyleSheet.flatten(native().style).color;
beforeEach(() => useSettingsStore.getState().set('useSystemFont', false));
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  useSettingsStore.getState().reset();
});

test('HUD labels paint before onLayout and use the new shaped advance when time changes', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<FlutterLabel>00:02</FlutterLabel>);
  });
  expect(paragraph()[0].props.width).toBe(52);
  expect(color()).toBe('transparent');
  await Renderer.act(async () =>
    tree.update(<FlutterLabel>1:00:02</FlutterLabel>),
  );
  expect(paragraph()[0].props.width).toBe(72);
  expect(native().measuredAdvance).toBeUndefined();
});

test('episode text shows while measuring then hands off to exactly one canvas', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterText showWhileMeasuring style={{ color: '#123456' }}>
        选集
      </FlutterText>,
    );
  });
  expect(color()).toBe('#123456');
  expect(paragraph()).toHaveLength(0);
  await Renderer.act(async () =>
    native().onLayout({ nativeEvent: { layout: { width: 99.5, height: 20 } } }),
  );
  expect(color()).toBe('transparent');
  expect(paragraph()).toHaveLength(1);
  expect(paragraph()[0].props.width).toBe(99.5);
});

test('placeholder content never reveals native glyphs while awaiting layout', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterText showWhileMeasuring bone>
        占位
      </FlutterText>,
    );
  });
  expect(color()).toBe('transparent');
  expect(paragraph()).toHaveLength(0);
});

test('flexible M3 labels ellipsize inside their allocated width and recover after widening', async () => {
  const { View } = require('react-native');
  const wrapper = () => tree.root.findAllByType(View)[0].props;
  const layout = (width: number) => Renderer.act(async () =>
    wrapper().onLayout({ nativeEvent: { layout: { width, height: 20 } } }),
  );
  await Renderer.act(async () => {
    tree = Renderer.create(
      <FlutterLabel numberOfLines={1} style={{ flexShrink: 1, marginHorizontal: 8 }}>
        质量档
      </FlutterLabel>,
    );
  });
  expect(wrapper().style).toMatchObject({ width: 30.75, flexShrink: 1, marginHorizontal: 8 });
  expect(paragraph()[0].props.width).toBe(31);
  await layout(21.25);
  expect(paragraph()[0].props.width).toBe(21.25);
  expect(tree.root.findByType(FlutterText).props.intrinsic).toBe(false);
  expect(native().children).toBe('质量档');
  await layout(30.67);
  expect(paragraph()[0].props.width).toBe(31);
  expect(tree.root.findByType(FlutterText).props.intrinsic).toBe(true);
});

test('timer text stays visible through layout without a separate canvas commit', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<FlutterText nativePaint variant="bodyMedium" style={{ color: '#123456' }}>定时关闭</FlutterText>);
  });
  expect(color()).toBe('#123456');
  expect(StyleSheet.flatten(native().style).fontFamily).toBe('MI_Sans_Regular');
  expect(native().nativePaint).toBeUndefined();
  expect(paragraph()).toHaveLength(0);
});
