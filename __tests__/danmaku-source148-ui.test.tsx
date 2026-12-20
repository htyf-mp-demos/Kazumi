import React from 'react';
import Renderer from 'react-test-renderer';
import {
  View as MockView,
  Text as MockText,
  TextInput,
  StyleSheet,
  FlatList,
  ScrollView as MockScroll,
} from 'react-native';
import { DanmakuSourceSheet } from '@/components/DanmakuSourceSheet';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import * as api from '@/services/danmaku';
import { storage } from '@/services/storage';
import { DanmakuSourceRow } from '@/components/DanmakuSourceRow';
const mockInk = {
  begin: jest.fn(),
  confirm: jest.fn(),
  cancel: jest.fn(),
  resize: jest.fn(),
  updateColor: jest.fn(),
  layer: null,
};
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: jest.fn(() => 1),
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-gesture-handler', () => ({
  Pressable: require('react-native').Pressable,
  GestureDetector: (p: any) => p.children,
  usePanGesture: (config: any) => config,
  ScrollView: require('react').forwardRef((p: any, ref: any) => (
    <MockScroll {...p} ref={ref} />
  )),
  FlatList: require('react-native').FlatList,
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react'),
    Native = require('react-native');
  return {
    BottomSheetModalProvider: (p: any) => p.children,
    BottomSheetScrollView: React.forwardRef((p: any, ref: any) => (
      <Native.ScrollView {...p} ref={ref} />
    )),
    BottomSheetFlatList: React.forwardRef((p: any, ref: any) => (
      <Native.FlatList {...p} ref={ref} />
    )),
  };
});
jest.mock('@/components/SourcePickerSheet', () => ({
  ...jest.requireActual('@/components/SourcePickerSheet'),
  SourceAdaptiveSheet: (p: any) => <MockView testID="adaptive" {...p} />,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => <MockView testID="loading" {...p} />,
}));
jest.mock('@/components/AppIcon', () => ({
  AppIcon: (p: any) => <MockView testID="icon" {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => mockInk,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
let tree: Renderer.ReactTestRenderer;
const close = jest.fn(),
  applied = jest.fn(),
  load = jest.fn(async () => true);
const anime = { animeId: 4, animeTitle: '测试番', typeDescription: 'TV' };
const button = (label: string) =>
  tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(n => typeof n.props.onPress === 'function')!;
const texts = () =>
  tree.root.findAllByType(MockText).map(n => n.props.children);
async function mount(presentation: 'portrait' | 'landscape' = 'portrait') {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuSourceSheet
        presentation={presentation}
        bangumiId={42}
        initialKeyword="初始"
        loadEpisode={load}
        onApplied={applied}
        onClose={close}
      />,
    );
  });
}
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.clearAllMocks();
  storage.remove('danmakuSearchHistory_42');
});
test('portrait uses the dedicated three-step header and88% surface with search/cancel and recent actions', async () => {
  storage.set('danmakuSearchHistory_42', '["最近"]');
  await mount();
  const surface = tree.root.findAllByProps({
    testID: 'source-route-sheet-surface',
  })[0];
  const layout = StyleSheet.flatten(surface.props.style);
  expect(layout.height).toBe(layout.maxHeight);
  expect(texts()).toContain('选择弹幕源');
  expect(button('返回')).toBeUndefined();
  expect(button('取消')).toBeDefined();
  expect(button('最近').props.accessibilityState.selected).toBeUndefined();
  expect(StyleSheet.flatten(button('最近').props.style).minHeight).toBe(48);
  expect(tree.root.findByType(TextInput).props).toMatchObject({
    value: '初始',
    autoFocus: true,
    returnKeyType: 'search',
    placeholder: '番剧名称',
  });
  expect(button('最近')).toBeDefined();
  expect(tree.root.findByProps({ name: 'closePlain' }).props.size).toBe(18);
  await Renderer.act(async () => button('清空').props.onPress());
  expect(tree.root.findByType(TextInput).props.value).toBe('');
  expect(button('清空')).toBeUndefined();
});
test('search result metadata,back,episode selection and successful apply follow the dedicated flow', async () => {
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: true });
  jest
    .spyOn(api, 'danmakuEpisodes')
    .mockResolvedValue([{ episodeId: 9, episodeTitle: '第九话' }]);
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(texts()).toEqual(
    expect.arrayContaining(['选择番剧', '仅显示部分结果', 'TV']),
  );
  await Renderer.act(async () => button('测试番').props.onPress());
  expect(texts()).toContain('选择分集');
  await Renderer.act(async () => button('第九话').props.onPress());
  expect(load).toHaveBeenCalledWith(9);
  expect(applied).toHaveBeenCalledWith(true);
  expect(close).toHaveBeenCalledTimes(1);
});
test('search, selection and dismissal queued before covering the source sheet expire', async () => {
  const search = jest.spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: false });
  const episodes = jest.spyOn(api, 'danmakuEpisodes')
    .mockResolvedValue([{ episodeId: 9, episodeTitle: '第九话' }]);
  type Route = NonNullable<React.ContextType<typeof SourceDialogRouteContext>>;
  const progress = { value: 1 } as Route['progress'];
  const view = (isCurrent: boolean) => (
    <SourceDialogRouteContext.Provider value={{ id: 255, progress, isCurrent, reversing: false }}>
      <DanmakuSourceSheet presentation="landscape" bangumiId={42}
        initialKeyword="初始" loadEpisode={load} onApplied={applied} onClose={close} />
    </SourceDialogRouteContext.Provider>
  );
  await Renderer.act(async () => { tree = Renderer.create(view(true)); });
  const oldSearch = button('搜索').props.onPress;
  const oldClose = button('关闭').props.onPress;
  await Renderer.act(async () => tree.update(view(false)));
  await Renderer.act(async () => tree.update(view(true)));
  await Renderer.act(async () => { oldSearch(); oldClose(); });
  expect(search).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(search).toHaveBeenCalledWith('初始');
  const oldAnime = button('测试番').props.onPress;
  await Renderer.act(async () => tree.update(view(false)));
  await Renderer.act(async () => tree.update(view(true)));
  await Renderer.act(async () => oldAnime());
  expect(episodes).not.toHaveBeenCalled();
  await Renderer.act(async () => button('测试番').props.onPress());
  expect(episodes).toHaveBeenCalledWith(4);
  await Renderer.act(async () => button('第九话').props.onPress());
  expect(load).toHaveBeenCalledWith(9);
  expect(close).toHaveBeenCalledTimes(1);
});

test('an unconfigured provider shows how to enable online search', async () => {
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(texts()).toContain('请在弹幕设置中配置弹弹play App ID 和 App Key');
});

test('loading keeps close while hiding back and all row input,then Source empty action returns to search', async () => {
  let release!: (value: api.DanmakuSearchResult) => void;
  jest.spyOn(api, 'searchDanmakuSources').mockReturnValue(
    new Promise(done => {
      release = done;
    }),
  );
  await mount();
  await Renderer.act(async () => {
    button('搜索').props.onPress();
  });
  expect(button('关闭')).toBeDefined();
  expect(button('返回')).toBeUndefined();
  expect(tree.root.findByProps({ testID: 'loading' }).props).toMatchObject({
    size: 22,
    accessibilityLabel: '搜索中…',
  });
  expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  await Renderer.act(async () => release({ animes: [], hasMore: false }));
  expect(texts()).toContain('未找到番剧');
  await Renderer.act(async () => button('返回搜索').props.onPress());
  expect(texts()).toContain('选择弹幕源');
});
test('landscape uses the right-side full-height surface,left28corners and no adaptive bottom surface', async () => {
  await mount('landscape');
  expect(tree.root.findAllByProps({ testID: 'adaptive' })).toHaveLength(0);
  const panel = tree.root.findByProps({ testID: 'danmaku-side-panel' });
  expect(StyleSheet.flatten(panel.props.style)).toMatchObject({
    borderTopLeftRadius: 28,
    borderBottomLeftRadius: 28,
    height: '100%',
  });
});
test('portrait anime results use intrinsic layout with a maximum height on their first render', async () => {
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: true });
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  const surface = tree.root.findAllByProps({
    testID: 'source-route-sheet-surface',
  })[0];
  const layout = StyleSheet.flatten(surface.props.style);
  expect(layout.height).toBeUndefined();
  expect(layout.maxHeight).toBeGreaterThan(0);
  expect(layout.flexShrink).toBe(1);
  const list = tree.root.findAllByProps({ testID: 'danmaku-anime-list' })[0];
  expect(list.props.onContentSizeChange).toBeUndefined();
});
test('dragging out of a row cancels its ink without selecting an episode', async () => {
  jest.useFakeTimers();
  const select = jest.fn();
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <DanmakuSourceRow
          title="测试"
          first
          last
          width={350}
          onPress={select}
        />,
      );
    });
    await Renderer.act(async () =>
      button('测试').props.onPressIn({
        nativeEvent: { locationX: 10, locationY: 20 },
      }),
    );
    await Renderer.act(async () => button('测试').props.onPressOut());
    await Renderer.act(async () => jest.runOnlyPendingTimers());
    expect(mockInk.cancel).toHaveBeenCalledTimes(1);
    expect(select).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});
test('user dragging interrupts the pending Source episode jump animation', async () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let next = 0;
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(callback => {
      callbacks.set(++next, callback);
      return next;
    });
  const cancel = jest
    .spyOn(globalThis, 'cancelAnimationFrame')
    .mockImplementation(id => {
      if (id != null) callbacks.delete(id);
    });
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: false });
  jest.spyOn(api, 'danmakuEpisodes').mockResolvedValue(
    Array.from({ length: 205 }, (_, i) => ({
      episodeId: i + 1,
      episodeTitle: `第${i + 1}话`,
    })),
  );
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  await Renderer.act(async () => button('测试番').props.onPress());
  expect(button('全部').props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(button('全部').props.style).minHeight).toBe(32);
  const fieldHeight = (label: string) => {
    for (let node = tree.root.findAllByType(TextInput).find(input => input.props.placeholder === label)?.parent; node; node = node.parent) {
      const style = StyleSheet.flatten(node.props.style);
      if (style?.overflow === 'hidden' && style.borderRadius === 16)
        return style.height;
    }
  };
  expect(fieldHeight('标题或集号')).toBe(46);
  expect(fieldHeight('集号')).toBe(46);
  await Renderer.act(async () => {
    tree.root.findByProps({ placeholder: '标题或集号' }).props.onChangeText('205');
  });
  expect(fieldHeight('标题或集号')).toBe(46);
  expect(button('清空')).toBeDefined();
  const segments = tree.root.findAllByType(MockScroll).find(node => node.props.horizontal);
  expect(segments?.props.keyboardShouldPersistTaps).toBe('handled');
  await Renderer.act(async () => button('101-200').props.onPress());
  expect(button('101-200').props.accessibilityState.selected).toBe(true);
  expect(tree.root.findByProps({ placeholder: '标题或集号' }).props.value).toBe('');

  const beforeLayout = next;
  await Renderer.act(async () => {
    tree.root.findByProps({ placeholder: '集号' }).props.onChangeText('205');
    button('跳转').props.onPress();
  });
  expect(tree.root.findByProps({ placeholder: '集号' }).props.value).toBe('');
  expect(next).toBe(beforeLayout);
  expect(button('201-205').props.accessibilityState.selected).toBe(true);
  await Renderer.act(async () =>
    tree.root.findByType(FlatList).props.onLayout({ nativeEvent: { layout: { height: 180 } } }),
  );
  const scheduled = next;
  expect(callbacks.has(scheduled)).toBe(true);
  const queuedTick = callbacks.get(scheduled)!;
  await Renderer.act(async () =>
    tree.root
      .findByType(FlatList)
      .props.onScrollBeginDrag?.({ nativeEvent: { contentOffset: { y: 0 } } }),
  );
  expect(cancel).toHaveBeenCalledWith(scheduled);
  expect(callbacks.has(scheduled)).toBe(false);
  await Renderer.act(async () => queuedTick(100));
  expect(next).toBe(scheduled);
  await Renderer.act(async () =>
    tree.root.findByType(FlatList).props.onLayout({ nativeEvent: { layout: { height: 200 } } }),
  );
  expect(next).toBe(scheduled);
  await Renderer.act(async () =>
    tree.root.findByType(FlatList).props.onScroll({ nativeEvent: { contentOffset: { y: 120 } } }),
  );
  await Renderer.act(async () =>
    tree.root.findByProps({ placeholder: '标题或集号' }).props.onChangeText('无匹配'),
  );
  expect(tree.root.findAllByType(FlatList)).toHaveLength(0);
  await Renderer.act(async () => {
    tree.root.findByProps({ placeholder: '集号' }).props.onChangeText('205');
    button('跳转').props.onPress();
  });
  expect(next).toBe(scheduled);
  await Renderer.act(async () =>
    tree.root.findByType(FlatList).props.onLayout({ nativeEvent: { layout: { height: 200 } } }),
  );
  expect(next).toBeGreaterThan(scheduled);
  const scroll = jest.spyOn(tree.root.findByType(FlatList).instance, 'scrollToOffset');
  await Renderer.act(async () => callbacks.get(next)!(200));
  expect(scroll).toHaveBeenCalledWith({ offset: 0, animated: false });
  await Renderer.act(async () => button('返回').props.onPress());
  const lastFrame = next;
  await Renderer.act(async () => button('测试番').props.onPress());
  expect(next).toBe(lastFrame);

});

test('portrait scrollables compete through RNGH native adapters while landscape stays on native scrolling', async () => {
  const {
    ScrollView: GestureScrollView,
  } = require('react-native-gesture-handler');
  await mount();
  expect(tree.root.findAllByType(GestureScrollView)).toHaveLength(1);
  await Renderer.act(async () => tree.unmount());
  await mount('landscape');
  expect(tree.root.findAllByType(GestureScrollView)).toHaveLength(0);
});

test.each(['portrait', 'landscape'] as const)('%s follows docked keyboard insets and ignores floating keyboards', async presentation => {
  const native = require('react-native');
  const listeners = new Map<string, (event: unknown) => void>();
  const landscape = presentation === 'landscape';
  const width = landscape ? 800 : 400;
  const height = landscape ? 400 : 800;
  jest.spyOn(native, 'useWindowDimensions')
    .mockReturnValue({ width, height, fontScale: 1, scale: 2 });
  jest.spyOn(native.Keyboard, 'addListener').mockImplementation(
    (name: unknown, listener: unknown) => {
      listeners.set(String(name), listener as (event: unknown) => void);
      return { remove: jest.fn() };
    },
  );
  const { withTiming } = require('react-native-reanimated');
  await mount(presentation);
  const actions = () =>
    tree.root.findByProps({ testID: 'danmaku-sheet-search-actions' }).props.style;
  expect(actions()).toMatchObject({ paddingTop: 12, paddingBottom: 18 });
  const changeFrame = (frameWidth: number, screenY = height - 180) =>
    listeners.get('keyboardWillChangeFrame')?.({
      endCoordinates: { width: frameWidth, height: 180, screenY },
    });
  await Renderer.act(async () => changeFrame(width));
  expect(withTiming).toHaveBeenLastCalledWith(180, expect.objectContaining({ duration: 180 }));
  expect(actions()).toMatchObject({
    paddingTop: landscape ? 4 : 12,
    paddingBottom: landscape ? 4 : 18,
  });
  await Renderer.act(async () => changeFrame(260));
  expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 180 }));
  expect(actions()).toMatchObject({ paddingTop: 12, paddingBottom: 18 });
  await Renderer.act(async () => changeFrame(width));
  await Renderer.act(async () => changeFrame(width, height - 240));
  expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 180 }));
  expect(actions()).toMatchObject({ paddingTop: 12, paddingBottom: 18 });
  await Renderer.act(async () => changeFrame(width));
  await Renderer.act(async () => listeners.get('keyboardWillHide')?.({}));
  expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 180 }));
  expect(actions()).toMatchObject({ paddingTop: 12, paddingBottom: 18 });
});

test('simultaneous search submissions send one request and failure allows a retry', async () => {
  let reject!: (error: Error) => void;
  const search = jest.spyOn(api, 'searchDanmakuSources')
    .mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }))
    .mockResolvedValueOnce({ animes: [anime], hasMore: false });
  storage.set('danmakuSearchHistory_42', '["旧搜索"]');
  await mount();
  const input = tree.root.findByType(TextInput).props;
  const recent = button('旧搜索').props.onPress;
  await Renderer.act(async () => {
    input.onChangeText('新检索词');
    input.onSubmitEditing();
    button('搜索').props.onPress();
    recent();
  });
  expect(search).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledWith('新检索词');
  await Renderer.act(async () => reject(new Error('test network failure')));
  expect(texts()).toContain('搜索失败');
  await Renderer.act(async () => button('返回搜索').props.onPress());
  expect(tree.root.findByType(TextInput).props.value).toBe('新检索词');
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(search).toHaveBeenCalledTimes(2);
  expect(button('测试番')).toBeDefined();
});

test.each<[string, string[]]>([
  ['{', []],
  ['null', []],
  ['["旧搜索",42,"另一个关键词"]', ['旧搜索', '另一个关键词']],
])('source search opens with malformed or mixed stored history %s', async (raw, valid) => {
  storage.set('danmakuSearchHistory_42', raw);
  jest.spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: false });
  await mount();
  expect(texts()).toEqual(expect.arrayContaining(valid));
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(button('测试番')).toBeDefined();
  expect(JSON.parse(storage.getString('danmakuSearchHistory_42')!))
    .toEqual(['初始', ...valid]);
});

test('failed episode apply restores the observed list offset without replaying a jump', async () => {
  jest.spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: false });
  jest.spyOn(api, 'danmakuEpisodes').mockResolvedValue(
    Array.from({ length: 30 }, (_, i) => ({
      episodeId: i + 1, episodeTitle: `第${i + 1}话`,
    })),
  );
  load.mockRejectedValueOnce(new Error('test apply failure'));
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  await Renderer.act(async () => button('测试番').props.onPress());
  const list = () => tree.root.findByType(FlatList);
  await Renderer.act(async () =>
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 192 } } }),
  );
  await Renderer.act(async () => button('第4话').props.onPress());
  expect(list().props.contentOffset).toEqual({ x: 0, y: 192 });
  expect(list().props.initialScrollIndex).toBe(3);
  expect(close).not.toHaveBeenCalled();
});

test('long anime titles use two visible lines and keep the trailing chevron', async () => {
  const title = '长番剧标题'.repeat(14);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DanmakuSourceRow title={title} width={260} first last onPress={() => {}} />,
    );
  });
  const text = tree.root.findAllByType(MockText)
    .find(node => node.props.children === title)!;
  expect(text.props.numberOfLines).toBe(2);
  expect(text.props.ellipsizeMode).toBe('tail');
  expect(button(title)).toBeDefined();
  expect(tree.root.findAllByProps({ name: 'chevronRight' }).length).toBeGreaterThan(0);
  const twoLines = [0, 24].map(y => ({ y, height: 24, ascender: 18 }));
  await Renderer.act(async () =>
    text.props.onTextLayout({ nativeEvent: { lines: twoLines } }),
  );
  const rowHeight = () => {
    for (let node = button(title).parent; node; node = node.parent) {
      const style = StyleSheet.flatten(node.props.style);
      if (style?.overflow === 'hidden' && typeof style.height === 'number')
        return style.height;
    }
  };
  const measured = rowHeight();
  expect(measured).toBeDefined();
  await Renderer.act(async () =>
    text.props.onTextLayout({ nativeEvent: { lines: [...twoLines, { y: 48, height: 24, ascender: 18 }] } }),
  );
  expect(rowHeight()).toBe(measured);
});

test('anime results render a window instead of mounting the entire reply', async () => {
  const animes = Array.from({ length: 500 }, (_, index) => ({
    ...anime, animeId: index + 1, animeTitle: `检索结果 ${index + 1}`,
  }));
  jest.spyOn(api, 'searchDanmakuSources')
    .mockResolvedValueOnce({ animes, hasMore: true });
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  expect(tree.root.findByType(FlatList).props.data).toEqual(animes);
  expect(button('检索结果 1')).toBeDefined();
  expect(button('检索结果 500')).toBeUndefined();
  expect(texts()).toContain('仅显示部分结果');
});
