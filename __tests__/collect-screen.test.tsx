import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Animated,
  Dimensions,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { CollectScreen } from '@/screens/CollectScreen';
import {
  CollectListTile,
  CollectPosterCard,
} from '@/components/CollectLibraryCards';
import { CollectSyncDialog } from '@/components/CollectSyncDialog';
import { CollectSortMenu } from '@/components/CollectLibraryControls';
import { changeSourceCollect } from '@/services/source-collect-actions';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { parseBangumiItem, type CollectedBangumi } from '@/types/bangumi';
const mockNav = {
    push: jest.fn(),
    navigate: jest.fn(),
    addListener: jest.fn((_event: string, _listener?: unknown) => () => {}),
  },
  mockScroll = jest.fn(),
  mockFocus = jest.fn(),
  mockBlur = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
  useNavigation: () => mockNav }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/components/SourceNetworkImage', () => ({
  SourceNetworkImage: (p: any) => <MockView testID="cover" {...p} />,
}));
jest.mock('@/components/ScreenHeader', () => ({
  ScreenHeader: (p: any) => (
    <MockView testID="toolbar" {...p}>
      {p.right}
    </MockView>
  ),
}));
jest.mock('@/components/CollectSyncDialog', () => ({
  CollectSyncDialog: (p: any) => <MockView testID="sync-dialog" {...p} />,
}));
jest.mock('react-native/Libraries/Components/TextInput/TextInput', () => {
  const React = require('react'),
    { View } = require('react-native');
  return {
    __esModule: true,
    default: React.forwardRef((p: any, ref: any) => {
      React.useImperativeHandle(
        ref,
        () => ({ focus: mockFocus, blur: mockBlur }),
        [],
      );
      return React.createElement(View, p);
    }),
  };
});
jest.mock('@/services/source-collect-actions', () => ({
  ...jest.requireActual('@/services/source-collect-actions'),
  changeSourceCollect: jest.fn(),
}));
jest.mock('react-native/Libraries/Lists/FlatList', () => {
  const React = require('react'),
    { View } = require('react-native');
  return {
    __esModule: true,
    default: React.forwardRef((p: any, ref: any) => {
      React.useImperativeHandle(
        ref,
        () => ({ scrollToOffset: (o: unknown) => mockScroll(p.testID, o) }),
        [p.testID],
      );
      return React.createElement(
        View,
        p,
        p.ListHeaderComponent,
        p.data.length
          ? p.data.map((r: unknown, i: number) =>
              React.createElement(
                React.Fragment,
                { key: p.keyExtractor(r, i) },
                p.renderItem({ item: r, index: i }),
              ),
            )
          : p.ListEmptyComponent,
      );
    }),
  };
});
jest.mock('react-native/Libraries/Components/ScrollView/ScrollView', () => {
  const React = require('react'),
    { View } = require('react-native');
  return {
    __esModule: true,
    default: React.forwardRef((p: any, ref: any) => {
      React.useImperativeHandle(
        ref,
        () => ({
          scrollTo: (o: unknown) => mockScroll(p.testID ?? 'pager', o),
        }),
        [p.testID],
      );
      return React.createElement(View, p);
    }),
  };
});
let tree: Renderer.ReactTestRenderer;
const row = (
  id: number,
  type: CollectedBangumi['type'],
  name: string,
  aliases: string[] = [],
  updatedAt = id,
): CollectedBangumi => ({
  bangumi: { ...parseBangumiItem({ id, name }), aliases },
  type,
  updatedAt,
});
const rows = [
  row(1, 1, 'Alpha', ['Beta']),
  row(2, 1, 'Alpha', ['Gamma']),
  row(3, 4, 'watched'),
  row(4, 2, 'planned'),
];
const node = (id: string) => tree.root.findAllByProps({ testID: id }).at(-1)!;
const input = () => tree.root.findByType(TextInput);
function press(label: string) {
  const n = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(x => typeof x.props.onPress === 'function');
  if (!n) throw Error(label);
  n.props.onPress();
}
function win(w: number, h: number) {
  Dimensions.set({
    window: { width: w, height: h, scale: 3, fontScale: 1 },
    screen: { width: w, height: h, scale: 3, fontScale: 1 },
  });
}
function Scene({ owner = true }: { owner?: boolean }) {
  return (
    <MockView>
      {owner ? <CollectScreen /> : null}
      <SourceDialogRouteHost />
    </MockView>
  );
}
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(<Scene />, {
      createNodeMock: () => ({
        focus: mockFocus,
        blur: mockBlur,
        measureLayout: (_root: unknown, cb: Function) => cb(0, 62, 370, 48),
        measureInWindow: (cb: Function) => cb(10, 20, 48, 48),
      }),
    });
  });
}
async function body(width: number, height: number) {
  await Renderer.act(async () =>
    node('collect-body').props.onLayout({
      nativeEvent: { layout: { width, height } },
    }),
  );
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  removeSourceToast();
  jest
    .spyOn(Animated, 'event')
    .mockImplementation(
      (_mapping, config) => event => config?.listener?.(event),
    );
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: rows, changes: {} });
  win(402, 874);
  jest.mocked(changeSourceCollect).mockReset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(e.id);
  jest.restoreAllMocks();
  jest.useRealTimers();
  useCollectStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
});
test('starts in watching, uses Source category order/counts and keeps the chosen layout local to this route', async () => {
  await mount();
  const tabs = tree.root.findAll(
    n =>
      n.props?.accessibilityRole === 'tab' &&
      typeof n.props.onPress === 'function',
  );
  expect(tabs.map(n => n.props.accessibilityLabel)).toEqual([
    '全部，4 部',
    '在看，2 部',
    '想看，1 部',
    '看过，1 部',
    '搁置，0 部',
    '抛弃，0 部',
  ]);
  expect(tabs[1].props.accessibilityState.selected).toBe(true);
  expect(node('toolbar').props).toMatchObject({
    title: '追番',
    toolbarHeight: 72,
    titleSize: 24,
    titleWeight: '700',
  });
  await Renderer.act(async () => press('卡片布局'));
  expect(tree.root.findAllByType(CollectPosterCard).length).toBeGreaterThan(0);
  expect(useSettingsStore.getState().settings.defaultCollectLayout).toBe(
    'list',
  );
  await Renderer.act(async () =>
    useSettingsStore.getState().set('defaultCollectLayout', 'list'),
  );
  expect(tree.root.findAllByType(CollectPosterCard).length).toBeGreaterThan(0);
  await Renderer.act(async () => press('列表布局'));
  expect(tree.root.findAllByType(CollectPosterCard)).toHaveLength(0);
});
test('AND alias search resets every category offset; category changes retain the query and close clears it', async () => {
  await mount();
  await body(402, 700);
  await Renderer.act(async () =>
    node('collect-results-1').props.onScroll({
      nativeEvent: { contentOffset: { x: 0, y: 180 } },
    }),
  );
  await Renderer.act(async () => press('搜索收藏'));
  await Renderer.act(async () => jest.runAllTimersAsync());
  expect(mockFocus).toHaveBeenCalled();
  await Renderer.act(async () => input().props.onChangeText(' Alpha   Beta '));
  expect(
    node('collect-results-1')
      .props.data.flat()
      .map((x: CollectedBangumi) => x.bangumi.id),
  ).toEqual([1]);
  expect(
    new Set(
      mockScroll.mock.calls
        .filter(
          x => String(x[0]).startsWith('collect-results-') && x[1].offset === 0,
        )
        .map(x => x[0]),
    ).size,
  ).toBe(6);
  await Renderer.act(async () => press('看过，0 部'));
  expect(input().props.value).toBe(' Alpha   Beta ');
  expect(
    node('collect-results-4').props.ListEmptyComponent.props.children.props
      .title,
  ).toBe('当前分类没有匹配的番剧');
  await Renderer.act(async () => press('收起搜索'));
  expect(input().props.value).toBe('');
  expect(node('collect-retained-search').props.style.display).toBe('none');
});
test('keeps one native input across keyboard paging replacement and wide/compact layouts, retaining sort and query', async () => {
  await mount();
  await body(402, 700);
  // Both native scroll ancestors must dispatch the first handled tap while the
  // search keyboard is open; RN's default would consume it to dismiss instead.
  expect(
    tree.root
      .findAll(n => n.props?.horizontal)
      .every(n => n.props.keyboardShouldPersistTaps === 'handled'),
  ).toBe(true);
  const field = input();
  await Renderer.act(async () => press('搜索收藏'));
  await Renderer.act(async () => field.props.onChangeText('alpha'));
  await Renderer.act(async () =>
    tree.root.findByType(CollectSortMenu).props.onChange('title'),
  );
  await body(402, 300);
  expect(tree.root.findAllByProps({ testID: 'collect-paged' })).toHaveLength(0);
  expect(input()).toBe(field);
  await Renderer.act(async () => win(900, 500));
  await body(900, 360);
  expect(input()).toBe(field);
  expect(field.props.value).toBe('alpha');
  expect(tree.root.findByType(CollectSortMenu).props).toMatchObject({
    value: 'title',
    showLabel: true,
  });
  await Renderer.act(async () => win(402, 874));
  await body(402, 700);
  expect(input()).toBe(field);
  expect(
    tree.root.findAllByProps({ testID: 'collect-paged' }).length,
  ).toBeGreaterThan(0);
});
test('per-entry pending state prevents duplicate status writes and sync, then Source dialog snapshots the plan', async () => {
  await mount();
  let release!: () => void;
  const gate = new Promise<void>(done => (release = done));
  jest.mocked(changeSourceCollect).mockReturnValue(gate);
  const tile = tree.root
    .findAllByType(CollectListTile)
    .find(n => n.props.entry.bangumi.id === 1)!;
  const action = tile.props.onChangeType;
  await Renderer.act(async () => {
    action(4);
    action(4);
    press('同步收藏');
  });
  expect(changeSourceCollect).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType(CollectSyncDialog)).toHaveLength(0);
  await Renderer.act(async () => release());
  await Renderer.act(async () => press('同步收藏'));
  expect(tree.root.findByType(CollectSyncDialog).props.plan).toEqual({
    webDav: false,
    bangumi: false,
  });
  await Renderer.act(async () =>
    useSettingsStore.getState().set('bangumiSyncEnable', true),
  );
  expect(tree.root.findByType(CollectSyncDialog).props.plan.bangumi).toBe(
    false,
  );
  await Renderer.act(async () =>
    tree.root.findByType(CollectSyncDialog).props.onClose('BangumiSync'),
  );
  expect(mockNav.push).toHaveBeenCalledWith('BangumiSync');
});

test('Source controller result still reaches the root after the initiating collection page is removed', async () => {
  await mount();
  let release!: () => void;
  const gate = new Promise<void>(done => (release = done));
  jest
    .mocked(changeSourceCollect)
    .mockImplementation(async (_item, _type, host) => {
      await gate;
      host.toast('已同步到 Bangumi');
    });
  const tile = tree.root
    .findAllByType(CollectListTile)
    .find(n => n.props.entry.bangumi.id === 1)!;
  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = tile.props.onChangeType(4);
  });
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    release();
    await pending;
  });
  expect(useSourceToast.getState().current?.message).toBe('已同步到 Bangumi');
});

test('root sync choice survives coverage, starts once and dismisses before pushing the selected Source settings route', async () => {
  await mount();
  const start = tree.root
    .findAllByProps({ accessibilityLabel: '同步收藏' })
    .find(n => typeof n.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => {
    start();
    start();
  });
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
  expect(tree.root.findAllByType(CollectSyncDialog)).toHaveLength(1);
  const id = sourceDialogRoutes.current!.id,
    content = tree.root.findByType(CollectSyncDialog);
  // Root/current ownership can change without disposing the retained caller.
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => <MockView testID="cover-page" />);
  });
  expect(tree.root.findAllByType(CollectSyncDialog)).toHaveLength(1);
  expect(content.props.plan).toEqual({ webDav: false, bangumi: false });
  mockNav.push.mockImplementationOnce(() =>
    expect(sourceDialogRoutes.current?.id).not.toBe(id),
  );
  await Renderer.act(async () => content.props.onClose('WebdavSync'));
  expect(mockNav.push).toHaveBeenCalledWith('WebdavSync');
  expect(mockNav.addListener.mock.calls.some(c => c[0] === 'blur')).toBe(false);
});
test('Back cancels a sync choice and a late old settings result cannot affect a newly opened task', async () => {
  await mount();
  await Renderer.act(async () => press('同步收藏'));
  const oldClose = tree.root.findByType(CollectSyncDialog).props.onClose;
  await Renderer.act(async () => expect(sourceDialogRoutes.back()).toBe(true));
  expect(mockNav.push).not.toHaveBeenCalled();
  await Renderer.act(async () => press('同步收藏'));
  const id = sourceDialogRoutes.current!.id;
  await Renderer.act(async () => oldClose('BangumiSync'));
  expect(sourceDialogRoutes.current!.id).toBe(id);
  expect(mockNav.push).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree.root.findByType(CollectSyncDialog).props.onClose('BangumiSync'),
  );
  expect(mockNav.push).toHaveBeenCalledTimes(1);
});
test('disposing the collection owner cancels its root choice and suppresses late navigation while the host remains mounted', async () => {
  await mount();
  await Renderer.act(async () => press('同步收藏'));
  const close = tree.root.findByType(CollectSyncDialog).props.onClose;
  await Renderer.act(async () => tree.update(<Scene owner={false} />));
  expect(sourceDialogRoutes.current).toBeUndefined();
  await Renderer.act(async () => close('WebdavSync'));
  expect(mockNav.push).not.toHaveBeenCalled();
});
