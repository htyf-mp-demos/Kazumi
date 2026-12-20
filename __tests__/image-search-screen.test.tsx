import React from 'react';
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  Keyboard,
  Linking,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { ImageSearchScreen } from '@/screens/ImageSearchScreen';
import {
  ImageSearchButton,
  ImageSearchResults,
  TraceFrame,
} from '@/components/ImageSearchWidgets';
import { pickTraceImage, searchTrace } from '@/services/trace-search';
import { parseTraceResponseText } from '@/services/trace-search';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';

const mockNav = { navigate: jest.fn(), popTo: jest.fn(), goBack: jest.fn() };
const mockRoute = { params: { returnToSearch: true } };
const mockScroll = jest.fn();
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
  useNavigation: () => mockNav,
  useRoute: () => mockRoute,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Components/ScrollView/ScrollView', () => {
  const React = require('react'),
    { View } = require('react-native');
  return {
    __esModule: true,
    default: React.forwardRef((props: any, ref: any) => {
      React.useImperativeHandle(
        ref,
        () => ({
          scrollTo: (command: unknown) => mockScroll(props.testID, command),
        }),
        [props.testID],
      );
      return React.createElement(View, props);
    }),
  };
});
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/components/SourceImageFieldPaint', () => ({
  ImageFieldBorderPaint: (p: any) => (
    <MockView testID="field-border-paint" {...p} />
  ),
  ImageFieldLabelPaint: (p: any) => (
    <MockView testID="field-label-paint" {...p} />
  ),
}));
jest.mock('@/services/trace-search', () => ({
  ...jest.requireActual('@/services/trace-search'),
  pickTraceImage: jest.fn(),
  searchTrace: jest.fn(),
}));
jest.mock('@/components/ScreenHeader', () => ({
  ScreenHeader: (p: any) => (
    <MockView testID="header" {...p}>
      {p.right}
    </MockView>
  ),
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => <MockView testID="loading" {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/MaterialUi', () => ({
  TreeDialog: (p: any) => (
    <MockView testID="help-dialog" {...p}>
      {p.children}
      {p.actions}
    </MockView>
  ),
}));

let tree: Renderer.ReactTestRenderer | null = null;
const selected = {
  uri: 'file:///shot.png',
  path: '/shot.png',
  name: 'shot.png',
  size: 100,
};
const result = parseTraceResponseText(
  '{"result":[{"filename":"fallback","similarity":0.91,"anilist":{"title":{"chinese":" 测试番 "}},"image":"https://trace/frame.jpg","video":"https://trace/video.mp4"},{"filename":"另一部","similarity":0.5}]}',
);
function windowSize(width: number, height: number, fontScale = 1) {
  Dimensions.set({
    window: { width, height, fontScale, scale: 3 },
    screen: { width, height, fontScale, scale: 3 },
  });
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(pickTraceImage).mockReset();
  jest.mocked(searchTrace).mockReset();
  jest.mocked(Clipboard.getString).mockResolvedValue('');
  windowSize(402, 874);
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  useSettingsStore.getState().reset();
  jest.useRealTimers();
  jest.restoreAllMocks();
});
async function mount(width = 402, height = 700) {
  await Renderer.act(async () => {
    tree = Renderer.create(<ImageSearchScreen />);
  });
  await resize(width, height);
  return tree!;
}
async function resize(width: number, height: number) {
  await Renderer.act(async () =>
    tree!.root
      .findByProps({ testID: 'image-search-body' })
      .props.onLayout({ nativeEvent: { layout: { width, height } } }),
  );
}
async function press(label: string) {
  const control = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(control).toBeDefined();
  await Renderer.act(async () => control.props.onPress());
}
async function type(value: string) {
  await Renderer.act(async () =>
    tree!.root.findByType(TextInput).props.onChangeText(value),
  );
}
async function tick(ms: number) {
  await Renderer.act(async () => jest.advanceTimersByTime(ms));
}
function texts() {
  return tree!.root.findAllByType(MockText).map(n => n.props.children);
}

test('gallery selection never recognizes automatically; cancel keeps the file and prior results, titles return to the same search route', async () => {
  jest
    .mocked(pickTraceImage)
    .mockResolvedValueOnce(selected)
    .mockResolvedValueOnce(null);
  jest.mocked(searchTrace).mockResolvedValue(result);
  const t = await mount();
  expect(t.root.findByProps({ testID: 'header' }).props.title).toBe('');
  expect(texts()).toContain('这一幕，\n出自哪部番？');
  await press('选择截图');
  expect(searchTrace).not.toHaveBeenCalled();
  expect(
    t.root.findAllByType(TraceFrame).find(n => n.props.preview)?.props,
  ).toMatchObject({ uri: selected.uri, local: true, height: 208 });
  await press('识别这张截图');
  expect(searchTrace).toHaveBeenCalledWith({ kind: 'file', image: selected });
  expect(t.root.findByType(ImageSearchResults).props.results).toHaveLength(2);
  await press('更换截图');
  expect(t.root.findByType(ImageSearchResults).props.results).toHaveLength(2);
  await press('搜索这部番');
  expect(mockNav.popTo).toHaveBeenLastCalledWith('Search', {
    keyword: '测试番',
    query: undefined,
    tag: undefined,
    imageSearchResultId: expect.any(Number),
  });
  const nonce = mockNav.popTo.mock.calls[0][1].imageSearchResultId;
  await press('搜索这部番');
  expect(mockNav.popTo.mock.calls[1][1].imageSearchResultId).toBeGreaterThan(
    nonce,
  );
});

test('URL preview waits 500ms, paste reports Source errors, Return submits once and blocks editing/source selection while busy', async () => {
  let complete!: (r: Awaited<ReturnType<typeof searchTrace>>) => void;
  jest.mocked(searchTrace).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        complete = resolve;
      }),
  );
  const t = await mount();
  await press('图片链接');
  await press('粘贴图片链接');
  expect(texts()).toContain('剪贴板里还没有图片链接');
  await type(' https://example.test/image.png ');
  await tick(499);
  expect(t.root.findAllByType(TraceFrame)).toHaveLength(0);
  await tick(1);
  expect(t.root.findByType(TraceFrame).props.uri).toBe(
    'https://example.test/image.png',
  );
  const input = t.root.findByType(TextInput);
  await Renderer.act(async () => input.props.onSubmitEditing());
  expect(searchTrace).toHaveBeenCalledTimes(1);
  expect(searchTrace).toHaveBeenCalledWith({
    kind: 'url',
    url: 'https://example.test/image.png',
  });
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(input.props.readOnly).toBe(true);
  expect(
    t.root
      .findAllByType(ImageSearchButton)
      .find(n => n.props.label === '正在识别')?.props.disabled,
  ).toBe(true);
  const sourceControl = t.root.findAllByProps({ accessibilityLabel: '本地图片' })
    .find(node => node.props.accessibilityState?.disabled);
  expect(sourceControl?.props.accessibilityState.disabled).toBe(true);
  expect(sourceControl?.props.onPress).toBeUndefined();
  expect(t.root.findByType(TextInput)).toBe(input);
  await Renderer.act(async () => complete({ results: [], error: '' }));
  expect(t.root.findByType(TextInput).props.readOnly).toBe(false);
  expect(texts()).toContain('没有找到匹配画面');
  expect(searchTrace).toHaveBeenCalledTimes(1);
});

test('split short/keyboard action placement retains the actual input; compact branch returns at the Source large-text boundary', async () => {
  windowSize(1000, 700);
  const t = await mount(950, 600);
  await press('图片链接');
  await type('https://example.test/a.png');
  const input = t.root.findByType(TextInput);
  expect(
    t.root.findAllByProps({ testID: 'image-search-pinned-action' }),
  ).toHaveLength(0);
  await resize(950, 400);
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(
    t.root.findAllByProps({ testID: 'image-search-pinned-action' }),
  ).not.toHaveLength(0);
  expect(texts()).toContain('用截图找到番名');
  await resize(950, 230);
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(
    t.root.findAllByProps({ testID: 'image-search-pinned-action' }),
  ).toHaveLength(0);
  await Renderer.act(async () => windowSize(1000, 700, 1.5));
  await resize(700, 600);
  expect(t.root.findAllByProps({ testID: 'image-search-split' })).toHaveLength(
    0,
  );
  expect(t.root.findByType(TextInput).props.value).toBe(
    'https://example.test/a.png',
  );
});

test('help keeps its dialog while opening the external provider; preview failure reports the shared toast', async () => {
  const open = jest
    .spyOn(Linking, 'openURL')
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(Error('no handler'));
  await mount();
  await press('搜图小贴士');
  expect(tree!.root.findByProps({ testID: 'help-dialog' }).props.title).toBe(
    '让截图更容易被找到',
  );
  await press('访问 trace.moe');
  expect(open).toHaveBeenLastCalledWith('https://trace.moe');
  expect(tree!.root.findAllByProps({ testID: 'help-dialog' })).not.toHaveLength(
    0,
  );
  await press('知道了');
  expect(tree!.root.findAllByProps({ testID: 'help-dialog' })).toHaveLength(0);
  jest.mocked(pickTraceImage).mockResolvedValueOnce(selected);
  jest.mocked(searchTrace).mockResolvedValueOnce(result);
  await press('选择截图');
  await press('识别这张截图');
  await press('预览片段');
  expect(open).toHaveBeenLastCalledWith('https://trace/video.mp4');
  expect(useSourceToast.getState().current?.message).toBe(
    '暂时无法打开链接，请稍后再试',
  );
});

test('external-link failure uses the Source mounted guard after the image page is removed', async () => {
  removeSourceToast();
  let reject!: (error: Error) => void;
  jest
    .spyOn(Linking, 'openURL')
    .mockReturnValueOnce(new Promise((_resolve, fail) => (reject = fail)));
  const t = await mount();
  await press('搜图小贴士');
  await press('访问 trace.moe');
  await Renderer.act(async () => t.unmount());
  await Renderer.act(async () => reject(Error('owned missing handler')));
  expect(useSourceToast.getState().current).toBeNull();
});

test('compact reveal uses measured visible bounds; manual scrolling dismisses the keyboard and suppresses the completion reveal', async () => {
  let complete!: (r: Awaited<ReturnType<typeof searchTrace>>) => void;
  jest.mocked(pickTraceImage).mockResolvedValueOnce(selected);
  jest.mocked(searchTrace).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        complete = resolve;
      }),
  );
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  const t = await mount(),
    scroll = t.root.findByProps({ testID: 'image-search-page-scroll' });
  await Renderer.act(async () => {
    scroll.props.onLayout({ nativeEvent: { layout: { height: 500 } } });
    scroll.props.onContentSizeChange(402, 900);
  });
  await press('选择截图');
  await press('识别这张截图');
  await Renderer.act(async () =>
    t.root
      .findByProps({ testID: 'image-search-results-anchor' })
      .props.onLayout({ nativeEvent: { layout: { y: 600 } } }),
  );
  await tick(20);
  expect(mockScroll).toHaveBeenLastCalledWith('image-search-page-scroll', {
    y: 400,
    animated: false,
  });
  await Renderer.act(async () => scroll.props.onScrollBeginDrag());
  expect(dismiss).toHaveBeenCalled();
  mockScroll.mockClear();
  await Renderer.act(async () => complete(result));
  await tick(1000);
  expect(mockScroll).not.toHaveBeenCalled();
});

test('compact and split source positions survive branch remounts without rewriting an active scroll position', async () => {
  windowSize(1000, 700);
  const t = await mount(500, 600);
  let scroll = t.root.findByProps({ testID: 'image-search-page-scroll' });
  await Renderer.act(async () =>
    scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 170 } } }),
  );
  await resize(950, 600);
  scroll = t.root.findByProps({ testID: 'image-search-source-scroll' });
  await Renderer.act(async () =>
    scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 80 } } }),
  );
  await resize(500, 600);
  scroll = t.root.findByProps({ testID: 'image-search-page-scroll' });
  const mountedOffset = (id: string) =>
    t.root
      .findAllByProps({ testID: id })
      .find(n => n.props.contentOffset !== undefined)!.props.contentOffset;
  expect(mountedOffset('image-search-page-scroll')).toEqual({ x: 0, y: 170 });
  const original = mountedOffset('image-search-page-scroll');
  await Renderer.act(async () =>
    scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 210 } } }),
  );
  await press('图片链接');
  expect(mountedOffset('image-search-page-scroll')).toBe(original);
  await resize(950, 600);
  expect(mountedOffset('image-search-source-scroll')).toEqual({ x: 0, y: 80 });
});

test('decorated input padding focuses the same field; outside pointer measurement preserves its paste region and ignores stale focus', async () => {
  const t = await mount();
  await press('图片链接');
  const current: any = t.root.findByType(TextInput).instance;
  current.focus = jest.fn();
  current.blur = jest.fn();
  current.isFocused = jest.fn(() => true);
  const field: any = t.root.findAll(
    n =>
      n.props.testID === 'image-search-url-field' &&
      n.instance &&
      typeof n.instance.measure === 'function',
  )[0].instance;
  field.measure = jest.fn((callback: (...v: number[]) => void) =>
    callback(0, 0, 368, 56, 16, 200),
  );
  await Renderer.act(async () =>
    t.root.findByProps({ testID: 'image-search-url-field' }).props.onPress(),
  );
  expect(current.focus).toHaveBeenCalledTimes(1);
  const capture = (x: number, y: number) =>
    t.root
      .findByProps({ testID: 'image-search-window' })
      .props.onStartShouldSetResponderCapture({
        nativeEvent: { pageX: x, pageY: y },
      });
  expect(capture(20, 210)).toBe(false);
  expect(capture(383, 250)).toBe(false);
  expect(current.blur).not.toHaveBeenCalled();
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  expect(capture(384, 250)).toBe(false);
  expect(current.blur).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
  current.blur.mockClear();
  let delayed!: (...v: number[]) => void;
  field.measure.mockImplementation((callback: (...v: number[]) => void) => {
    delayed = callback;
  });
  capture(0, 0);
  current.isFocused.mockReturnValue(false);
  delayed(0, 0, 368, 56, 16, 200);
  expect(current.blur).not.toHaveBeenCalled();
});
