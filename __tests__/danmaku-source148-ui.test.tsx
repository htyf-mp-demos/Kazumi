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
import * as api from '@/services/danmaku';
import { storage } from '@/services/storage';
import { DanmakuSourceRow } from '@/components/DanmakuSourceRow';
const mockInk = {
  begin: jest.fn(),
  confirm: jest.fn(),
  cancel: jest.fn(),
  resize: jest.fn(),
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
  expect(tree.root.findByType(TextInput).props).toMatchObject({
    value: '初始',
    autoFocus: true,
    returnKeyType: 'search',
    placeholder: '番剧名称',
  });
  expect(button('最近')).toBeDefined();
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
  await Renderer.act(async () =>
    tree.root.findByProps({ placeholder: '集号' }).props.onChangeText('205'),
  );
  await Renderer.act(async () => button('跳转').props.onPress());
  const scheduled = next;
  expect(callbacks.has(scheduled)).toBe(true);
  await Renderer.act(async () =>
    tree.root
      .findByType(FlatList)
      .props.onScrollBeginDrag?.({ nativeEvent: { contentOffset: { y: 0 } } }),
  );
  expect(cancel).toHaveBeenCalledWith(scheduled);
  expect(callbacks.has(scheduled)).toBe(false);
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
