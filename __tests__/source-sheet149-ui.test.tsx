import { SourceRouteBottomSheet } from '@/components/SourceRouteBottomSheet';
import Renderer from 'react-test-renderer';
import { View as MockView, Text as MockText, StyleSheet } from 'react-native';
import {
  DanmakuSourceSheet,
  showDanmakuSourceSheet,
} from '@/components/DanmakuSourceSheet';
import { SourceDialogRouteSurface } from '@/components/SourceDialogRouteHost';
import { withTiming } from 'react-native-reanimated';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import * as api from '@/services/danmaku';
import { storage } from '@/services/storage';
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
  ReduceMotion: { Never: 'never' },
  runOnUI: (f: Function) => f,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-gesture-handler', () => ({
  Pressable: require('react-native').Pressable,
  GestureDetector: (p: any) => p.children,
  usePanGesture: (config: any) => config,
  ScrollView: require('react-native').ScrollView,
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
const mockSafe = { top: 62, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockSafe,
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
  Object.assign(mockSafe, { top: 62, bottom: 34, left: 0, right: 0 });
  jest.restoreAllMocks();
  jest.clearAllMocks();
  storage.remove('danmakuSearchHistory_42');
});

test('portrait sheet animation belongs to the root route,including partial reverse and disposal', async () => {
  const pending = showDanmakuSourceSheet({
    bangumiId: 42,
    initialKeyword: '初始',
    loadEpisode: load,
    onApplied: applied,
  });
  const entry = sourceDialogRoutes.getSnapshot().at(-1)!;
  try {
    expect(entry.animationStyle).toEqual({
      forwardMs: 250,
      reverseMs: 200,
      zeroWhenReduced: true,
      nativeExit: false,
    });
  } finally {
    sourceDialogRoutes.back();
    const reverse = sourceDialogRoutes
      .getSnapshot()
      .find(e => e.id === entry.id);
    if (reverse) sourceDialogRoutes.complete(entry.id, reverse.revision, true);
    await pending;
  }
});
test('portrait is a bottom-anchored native layout capped at88%,without a deferred numeric snap', async () => {
  await mount();
  const surface = tree.root.findAllByProps({
    testID: 'source-route-sheet-surface',
  })[0];
  expect(surface).toBeDefined();
  expect(tree.root.findAllByProps({ testID: 'adaptive' })).toHaveLength(0);
  const layout = StyleSheet.flatten(surface.props.style);
  expect(layout.maxHeight).toBeGreaterThan(0);
  expect(layout.height).toEqual(layout.maxHeight);
  const handle = surface.findAll(node => node.props.accessibilityActions?.[0]?.name === 'dismiss')[0];
  expect(StyleSheet.flatten(handle.props.style)).toMatchObject({
    height: 48,
    paddingVertical: 22,
  });

});
test('landscape anchors the sheet in the asymmetric safe area and keeps its bottom edge', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 840, height: 400, scale: 3, fontScale: 1,
  });
  Object.assign(mockSafe, { top: 0, bottom: 21, left: 59, right: 0 });
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceRouteBottomSheet expanded onClose={close} />);
  });
  const anchor = tree.root.findAllByProps({ testID: 'source-route-sheet-anchor' })[0];
  const style = StyleSheet.flatten(anchor.props.style);
  expect(style.width).toBeCloseTo(604.8);
  expect(style.left).toBeCloseTo(147.1);
  expect(style).toMatchObject({ bottom: 0, maxHeight: 360 });
});

test('the first successful anime render uses intrinsic layout before any content-size callback', async () => {
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: true });
  await mount();
  await Renderer.act(async () => button('搜索').props.onPress());
  const surface = tree.root.findAllByProps({
    testID: 'source-route-sheet-surface',
  })[0];
  expect(surface).toBeDefined();
  const layout = StyleSheet.flatten(surface.props.style);
  expect(layout.height).toBeUndefined();
  expect(layout.flexShrink).toBe(1);
  const list = tree.root.findAllByProps({ testID: 'danmaku-anime-list' })[0];
  expect(list.props.onContentSizeChange).toBeUndefined();
  expect(StyleSheet.flatten(list.props.style).flexShrink).toBe(1);
});

test('closing an entering portrait route at40percent reverses for80ms and retains the subtree until completion', async () => {
  const timers: ((done?: boolean) => void)[] = [];
  jest.mocked(withTiming).mockImplementation((target, _config, done) => {
    if (done) {
      timers.push(done);
      return target === 1 ? 0.4 : 0;
    }
    return target;
  });
  const pending = showDanmakuSourceSheet({
    bangumiId: 42,
    initialKeyword: '初始',
    loadEpisode: load,
    onApplied: applied,
  });
  const first = sourceDialogRoutes.getSnapshot().at(-1)!;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceDialogRouteSurface
        entry={{ ...first, content: <MockText>保留</MockText> }}
        isCurrent
      />,
    );
  });
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBe(250);
  sourceDialogRoutes.back();
  const reverse = sourceDialogRoutes
    .getSnapshot()
    .find(e => e.id === first.id)!;
  await Renderer.act(async () =>
    tree.update(
      <SourceDialogRouteSurface
        entry={{ ...reverse, content: <MockText>保留</MockText> }}
        isCurrent={false}
      />,
    ),
  );
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBe(80);
  expect(tree.root.findByType(MockText).props.children).toBe('保留');
  await Renderer.act(async () => timers.at(-1)?.(true));
  expect(
    sourceDialogRoutes.getSnapshot().find(e => e.id === first.id),
  ).toBeUndefined();
  await pending;
});

it('starts the surface spring alongside the barrier without a JS animation frame', async () => {
  const frame = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 1);
  const spring = jest.mocked(require('react-native-reanimated').withSpring);
  spring.mockClear();
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceRouteBottomSheet expanded onClose={close}><MockView /></SourceRouteBottomSheet>);
    });
    expect(spring).toHaveBeenCalledWith(1, expect.objectContaining({ mass: 1, stiffness: 380 }));
  } finally {
    frame.mockRestore();
  }
});
