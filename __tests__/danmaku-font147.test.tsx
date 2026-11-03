import React from 'react';
import Renderer from 'react-test-renderer';
import { Text, View as MockView } from 'react-native';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import { useSettingsStore } from '@/stores/settings-store';
import {
  getFlutterFont,
  measureFlutterTextWidth,
} from '@/services/flutter-font';

jest.mock('@/services/flutter-font', () => ({
  FLUTTER_FONT_FAMILY: 'KazumiMiSans',
  getFlutterFont: jest.fn(() => undefined),
  measureFlutterTextWidth: jest.fn(() => 73),
}));
// The native SkParagraph bridge is unavailable in Jest. Keep the actual layer,
// emitter, bullet and glyph; expose the paragraph's native style at the boundary.
jest.mock('@shopify/react-native-skia', () => ({
  PaintStyle: { Stroke: 1 },
  Canvas: (p: any) => <MockView {...p} />,
  Paragraph: (p: any) => <MockView {...p} />,
  Skia: {
    Color: (value: string) => value,
    Paint: () => ({
      setColor() {},
      setStyle() {},
      setStrokeWidth() {},
      dispose() {},
    }),
    ParagraphBuilder: {
      Make: () => {
        let style: unknown;
        const builder = {
          pushStyle(value: unknown) {
            style = value;
            return builder;
          },
          addText() {
            return builder;
          },
          build: () => ({
            style,
            layout() {},
            getHeight: () => 27,
            dispose() {},
          }),
          dispose() {},
        };
        return builder;
      },
    },
  },
}));

const entries = [
  {
    time: 2,
    type: 5,
    color: '#ffffff',
    text: '测试',
    source: 'dandan' as const,
  },
];
let tree: Renderer.ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('danmakuBorder', false);
  useSettingsStore.getState().set('danmakuFontSize', 25);
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
  useSettingsStore.getState().reset();
});
async function emit(useSystemFont: boolean) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuLayer
        entries={entries}
        time={2}
        width={400}
        height={200}
        useSystemFont={useSystemFont}
      />,
    );
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1001));
}

test('cached system family controls both emission width and native fallback even when the global setting selects MiSans', async () => {
  await emit(true);
  const text = tree.root.findByType(Text);
  expect(text.props.style.fontFamily).toBeUndefined();
  expect(text.props.children).toBe('测试');
  expect(measureFlutterTextWidth).not.toHaveBeenCalled();
  expect(text.parent?.props.style.width).toBe(50);
});

test('cached MiSans family controls width and fallback even when the global setting selects system font', async () => {
  useSettingsStore.getState().set('useSystemFont', true);
  await emit(false);
  const text = tree.root.findByType(Text);
  expect(text.props.style.fontFamily).toBe('MI_Sans_Regular');
  expect(text.parent?.props.style.width).toBe(73);
  expect(measureFlutterTextWidth).toHaveBeenCalledWith('测试', 25, 500);
});

test('cached MiSans uses its SkParagraph provider while later global font changes do not replace an active glyph', async () => {
  const provider = {};
  jest.mocked(getFlutterFont).mockReturnValue(provider as never);
  useSettingsStore.getState().set('useSystemFont', true);
  await emit(false);
  const { Paragraph } = require('@shopify/react-native-skia');
  expect(
    tree.root.findByType(Paragraph).props.paragraph.style.fontFamilies,
  ).toEqual(['KazumiMiSans']);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', false),
  );
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', true),
  );
  expect(
    tree.root.findByType(Paragraph).props.paragraph.style.fontFamilies,
  ).toEqual(['KazumiMiSans']);
  jest.mocked(getFlutterFont).mockReturnValue(undefined);
});
test('disabled emission retains the item timer phase when reenabled', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuLayer
        entries={entries}
        time={2}
        width={400}
        height={200}
        useSystemFont
        enabled={false}
      />,
    );
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1500));
  expect(tree.root.findAllByType(Text)).toHaveLength(0);
  await Renderer.act(async () =>
    tree.update(
      <DanmakuLayer
        entries={entries}
        time={2}
        width={400}
        height={200}
        useSystemFont
        enabled
      />,
    ),
  );
  await Renderer.act(async () => jest.advanceTimersByTime(501));
  expect(tree.root.findByType(Text).props.children).toBe('测试');
});
test('HUD clear removes visible comments while keeping a scheduled batch that can finish after a rapid off/on', async () => {
  const batch = [entries[0], { ...entries[0], text: '稍后' }];
  const view = (generation: number) => (
    <DanmakuLayer
      entries={batch}
      time={2}
      width={400}
      height={200}
      useSystemFont
      canvasClearGeneration={generation}
    />
  );
  await Renderer.act(async () => {
    tree = Renderer.create(view(0));
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1001));
  expect(tree.root.findByType(Text).props.children).toBe('测试');
  await Renderer.act(async () => tree.update(view(1)));
  expect(tree.root.findAllByType(Text)).toHaveLength(0);
  await Renderer.act(async () => jest.advanceTimersByTime(500));
  expect(tree.root.findByType(Text).props.children).toBe('稍后');
});
test('replacing controller comment data does not destroy comments already on the canvas', async () => {
  await emit(true);
  await Renderer.act(async () =>
    tree.update(
      <DanmakuLayer
        entries={[]}
        time={2}
        width={400}
        height={200}
        useSystemFont
      />,
    ),
  );
  expect(tree.root.findByType(Text).props.children).toBe('测试');
});
test.each([
  [100, 2],
  [500, 1],
])(
  'scheduled comments check playing at their actual due time,with a%i-ms pause',
  async (pause, count) => {
    const batch = [entries[0], { ...entries[0], text: '稍后' }];
    const view = (paused: boolean) => (
      <DanmakuLayer
        entries={batch}
        time={2}
        width={400}
        height={200}
        useSystemFont
        paused={paused}
      />
    );
    await Renderer.act(async () => {
      tree = Renderer.create(view(false));
    });
    await Renderer.act(async () => jest.advanceTimersByTime(1100));
    await Renderer.act(async () => tree.update(view(true)));
    await Renderer.act(async () => jest.advanceTimersByTime(pause));
    await Renderer.act(async () => tree.update(view(false)));
    await Renderer.act(async () =>
      jest.advanceTimersByTime(1900 - 1100 - pause),
    );
    expect(tree.root.findAllByType(Text)).toHaveLength(count);
  },
);
