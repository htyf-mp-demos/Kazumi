import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Animated,
  Dimensions,
  Image,
  Text as MockText,
  View as MockView,
  StyleSheet,
} from 'react-native';
import {
  ImageSearchResults,
  ImageSearchButton,
  TraceFrame,
} from '@/components/ImageSearchWidgets';
import { parseTraceResponseText } from '@/services/trace-search';
import { useSettingsStore } from '@/stores/settings-store';
import { SourceStateAction } from '@/components/SourceStateAction';
import { colors } from '@/theme/colors';
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => <MockView testID="loading" {...p} />,
}));
let mockReduced = true;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
const onSelect = jest.fn(),
  onPreview = jest.fn(),
  onRetry = jest.fn();
const results = parseTraceResponseText(
  '{"result":[{"filename":"最佳","similarity":0.86,"episode":2,"from":61.9,"to":64,"video":"https://trace/video","image":"https://trace/best"},{"filename":"次佳","similarity":0.4,"image":"https://trace/other"}]}',
).results;
let tree: Renderer.ReactTestRenderer | null = null;
function dimensions(fontScale = 1, height = 874) {
  Dimensions.set({
    window: { width: 402, height, scale: 3, fontScale },
    screen: { width: 402, height, scale: 3, fontScale },
  });
}
beforeEach(() => {
  dimensions();
  mockReduced = true;
  jest.clearAllMocks();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  useSettingsStore.getState().reset();
});
async function render(
  p: Partial<React.ComponentProps<typeof ImageSearchResults>> = {},
) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ImageSearchResults
        results={results}
        searching={false}
        error=""
        onSelect={onSelect}
        onPreview={onPreview}
        onRetry={onRetry}
        {...p}
      />,
    );
  });
  return tree!;
}
function text() {
  return tree!.root.findAllByType(MockText).map(n => n.props.children);
}
test('the shared M3 action paints hover, keyboard focus and pressed overlays', async () => {
  const action = (disabled = false) => (
    <SourceStateAction label="重新识别" onPress={onRetry} disabled={disabled} />
  );
  await Renderer.act(async () => {
    tree = Renderer.create(action());
  });
  const button = () =>
    tree!.root.find(
      node =>
        node.props.accessibilityLabel === '重新识别' &&
        typeof node.props.style === 'function',
    ).props;
  const overlay = (pressed = false) =>
    button().style({ pressed }).backgroundColor;
  expect(overlay()).toBe('transparent');
  await Renderer.act(async () => button().onHoverIn());
  expect(overlay()).toBe(colors.onPrimary + '14');
  await Renderer.act(async () => button().onFocus());
  expect(overlay()).toBe(colors.onPrimary + '1a');
  await Renderer.act(async () => button().onBlur());
  expect(overlay(true)).toBe(colors.onPrimary + '1a');
  const shape = jest.spyOn(Animated.Value.prototype, 'setValue');
  try {
    await Renderer.act(async () => button().onPressIn());
    expect(shape).toHaveBeenLastCalledWith(1);
    await Renderer.act(async () => { button().onPointerCancel(); });
    expect(shape).toHaveBeenLastCalledWith(0);
    await Renderer.act(async () => {
      button().onFocus();
      button().onPressIn();
    });
    await Renderer.act(async () => button().onBlur());
    expect(shape).toHaveBeenLastCalledWith(0);
    await Renderer.act(async () => { button().onPressIn(); });
    await Renderer.act(async () => tree!.update(action(true)));
    expect(shape).toHaveBeenLastCalledWith(0);
    await Renderer.act(async () => button().onPressIn());
    expect(shape).toHaveBeenLastCalledWith(0);
  } finally {
    shape.mockRestore();
  }
  expect(overlay(true)).toBe('transparent');
  await Renderer.act(async () => tree!.update(action()));
  expect(overlay()).toBe('transparent');
  await Renderer.act(async () => button().onFocus());
  expect(overlay()).toBe(colors.onPrimary + '1a');
});
test('enabling reduced motion finishes the current M3 button shape immediately', async () => {
  const action = () => <SourceStateAction label="重试" onPress={onRetry} />;
  mockReduced = false;
  await Renderer.act(async () => { tree = Renderer.create(action()); });
  const button = tree!.root.find(node =>
    node.props.accessibilityLabel === '重试' && typeof node.props.style === 'function',
  );
  const shape = jest.spyOn(Animated.Value.prototype, 'setValue');
  try {
    await Renderer.act(async () => { button.props.onPressIn(); });
    shape.mockClear();
    mockReduced = true;
    await Renderer.act(async () => { tree!.update(action()); });
    expect(shape).toHaveBeenLastCalledWith(1);
  } finally {
    shape.mockRestore();
  }
});
async function press(label: string) {
  await Renderer.act(async () =>
    tree!.root
      .findAll(
        n =>
          n.props.accessibilityLabel === label &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress(),
  );
}
async function layout(id: string, width: number) {
  await Renderer.act(async () =>
    tree!.root
      .findByProps({ testID: id })
      .props.onLayout({ nativeEvent: { layout: { width } } }),
  );
}

test('loading supersedes old matches; exact no-match and retry failures retain separate Source states', async () => {
  await render({ searching: true, error: '旧错误' });
  expect(text()).toContain('正在寻找这一幕');
  expect(tree!.root.findAllByType(TraceFrame)).toHaveLength(0);
  await Renderer.act(async () =>
    tree!.update(
      <ImageSearchResults
        results={[]}
        searching={false}
        error="未找到匹配结果"
        onSelect={onSelect}
        onPreview={onPreview}
        onRetry={onRetry}
      />,
    ),
  );
  expect(text()).toContain('没有找到匹配画面');
  expect(
    tree!.root.findAll(n => n.props.accessibilityLabel === '重新识别'),
  ).toHaveLength(0);
  await Renderer.act(async () =>
    tree!.update(
      <ImageSearchResults
        results={[]}
        searching={false}
        error="请求失败"
        onSelect={onSelect}
        onPreview={onPreview}
        onRetry={onRetry}
      />,
    ),
  );
  expect(text()).toContain('这次识别未完成');
  expect(text()).toContain('请求失败');
  await press('重新识别');
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('best match and other rows expose different Source actions, low similarity, episode and time labels', async () => {
  await render({ error: '部分提示' });
  expect(text()).toContain('相似度偏低，建议对照画面，或换一张截图。');
  expect(text()).toContain('部分提示');
  expect(text()).toContain('其他相似片段');
  expect(text().flat()).toContain('第 2 集');
  expect(text().flat()).toContain('01:01 – 01:04');
  await press('搜索这部番');
  expect(onSelect).toHaveBeenLastCalledWith('最佳');
  await press('预览片段');
  expect(onPreview).toHaveBeenLastCalledWith('https://trace/video');
  await press('搜索 次佳');
  expect(onSelect).toHaveBeenLastCalledWith('次佳');
  await Renderer.act(async () =>
    tree!.update(
      <ImageSearchResults
        results={[{ ...results[0], similarity: 0.87, video: 'file:///video' }]}
        searching={false}
        error=""
        onSelect={onSelect}
        onPreview={onPreview}
      />,
    ),
  );
  expect(text()).not.toContain('相似度偏低，建议对照画面，或换一张截图。');
  expect(
    tree!.root.findAll(n => n.props.accessibilityLabel === '预览片段'),
  ).toHaveLength(0);
});

test('other thumbnails obey 300/400 inner-width and 1.5 text-scale boundaries; best frame uses full-window height', async () => {
  const t = await render();
  expect(t.root.findAllByType(TraceFrame)).toHaveLength(1);
  await layout('image-other-match-row', 299);
  expect(t.root.findAllByType(TraceFrame)).toHaveLength(1);
  await layout('image-other-match-row', 300);
  expect(t.root.findAllByType(TraceFrame)).toHaveLength(2);
  expect(
    StyleSheet.flatten(t.root.findAllByType(TraceFrame)[1].parent!.props.style)
      .width,
  ).toBe(80);
  await layout('image-other-match-row', 400);
  expect(
    StyleSheet.flatten(t.root.findAllByType(TraceFrame)[1].parent!.props.style)
      .width,
  ).toBe(112);
  await Renderer.act(async () => dimensions(1.5, 499));
  expect(t.root.findAllByType(TraceFrame)).toHaveLength(1);
  expect(t.root.findByType(TraceFrame).props.height).toBe(112);
  await Renderer.act(async () => dimensions(1, 500));
  expect(t.root.findAllByType(TraceFrame)[0].props.height).toBe(200);
  await layout('image-best-match', 600);
  const bestFrame = t.root.findAllByType(TraceFrame)[0];
  let ancestor = bestFrame.parent;
  while (
    ancestor &&
    StyleSheet.flatten(ancestor.props.style)?.paddingLeft !== 12
  )
    ancestor = ancestor.parent;
  expect(ancestor).not.toBeNull();
  expect(StyleSheet.flatten(ancestor!.props.style)).toMatchObject({
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 12,
  });
});

test('remote screenshot uses contain with loading and inline decode failure; local screenshot has no remote spinner', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <TraceFrame
        uri="https://trace/original"
        height={208}
        preview
        label="待识别的完整截图"
      />,
    );
  });
  const frame = tree!.root.findByType(Image);
  expect(frame.props.source).toEqual({ uri: 'https://trace/original' });
  expect(frame.props.resizeMode).toBe('contain');
  expect(
    tree!.root.findAllByProps({ accessibilityLabel: '正在加载截图' }),
  ).not.toHaveLength(0);
  await Renderer.act(async () => frame.props.onError());
  expect(
    text().some(value => JSON.stringify(value).includes('暂时无法预览')),
  ).toBe(true);
  expect(tree!.root.findAllByType(Image)).toHaveLength(0);
  await Renderer.act(async () =>
    tree!.update(
      <TraceFrame
        uri="file:///original.png"
        height={136}
        preview
        local
        label="待识别的完整截图"
      />,
    ),
  );
  expect(
    tree!.root.findAllByProps({ accessibilityLabel: '正在加载截图' }),
  ).toHaveLength(0);
  expect(tree!.root.findByType(Image).props.source).toEqual({
    uri: 'file:///original.png',
  });
  expect(
    StyleSheet.flatten(tree!.root.findByType(Image).props.style).opacity,
  ).toBe(1);
});

test('installed Material icon-button padding and gap scale independently; primary action retains its explicit padding', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ImageSearchButton label="搜索这部番" icon="search" onPress={onSelect} />,
    );
  });
  const geometry = () =>
    tree!.root
      .findAll(
        n =>
          n.props.accessibilityLabel === '搜索这部番' &&
          typeof n.props.style === 'function',
      )[0]
      .props.style({ pressed: false });
  expect(geometry()).toMatchObject({
    paddingLeft: 16,
    paddingRight: 24,
    paddingVertical: 0,
    gap: 8,
  });
  await Renderer.act(async () => dimensions(2));
  expect(geometry()).toMatchObject({
    paddingLeft: 8,
    paddingRight: 12,
    gap: 4,
  });
  await Renderer.act(async () => dimensions(2.5));
  expect(geometry()).toMatchObject({ paddingLeft: 6, paddingRight: 9, gap: 4 });
  await Renderer.act(async () => {
    dimensions();
    tree!.update(
      <ImageSearchButton
        label="搜索这部番"
        icon="imageSearch"
        primary
        minimumHeight={56}
        onPress={onSelect}
      />,
    );
  });
  expect(geometry()).toMatchObject({
    minHeight: 56,
    paddingLeft: 24,
    paddingRight: 24,
    paddingVertical: 12,
  });
  expect(geometry().gap).toBeCloseTo(8 - 4 * (16 / 14 - 1));
});
