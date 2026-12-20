import React from 'react';
import Renderer from 'react-test-renderer';
import { FlatList } from 'react-native';
import { InfoScreen } from '@/screens/InfoScreen';
import { InfoHeaderCard } from '@/components/InfoHeaderCard';
import { PageOverlayHost } from '@/components/PageOverlay';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { initialSubjectState } from '@/services/subject-session';
import { parseBangumiItem } from '@/types/bangumi';

const mockItem = parseBangumiItem({
  id: 1,
  name: '同一条目',
  summary: '简介',
  rating: { total: 10, count: Array(10).fill(1) },
});
const mockDetails = {
  ...initialSubjectState(mockItem),
  load: jest.fn(),
  reload: jest.fn(),
  refreshMetadata: jest.fn(),
};
mockDetails.tabs.persons = {
  rows: Array.from({ length: 200 }, (_, id) => ({
    person: { id, name: `人员${id}`, images: {} },
    relations: ['导演'],
  })),
  offset: 200,
  phase: 'loaded',
  hasLoaded: true,
};
jest.mock('@/hooks/useSubjectDetails', () => ({
  useSubjectDetails: () => mockDetails,
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { bangumi: mockItem } }),
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/SourceNetworkImage', () => ({
  SourceNetworkImage: () => null,
}));
jest.mock('@/components/SourceSkeleton', () => ({
  SourceSkeleton: () => null,
  SkeletonBone: () => null,
  InfoOverviewSkeleton: () => null,
}));
jest.mock('@/components/InfoHeaderCard', () => ({
  InfoHeaderCard: () => null,
}));
jest.mock('@/components/InfoHeaderBackdrop', () => ({
  InfoHeaderBackdrop: () => null,
}));
jest.mock('@/components/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/components/InfoActionsMenu', () => ({
  InfoActionsMenu: () => null,
}));
jest.mock('@/components/AppSheet', () => ({ AppSheet: () => null }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/InfoOverview', () => ({ InfoOverview: () => null }));

function select(tree: Renderer.ReactTestRenderer, label: string) {
  const tab = tree.root
    .findAllByProps({ accessibilityRole: 'tab' })
    .find(
      node =>
        typeof node.props.onPress === 'function' &&
        node.findAllByProps({ children: label }).length,
    );
  if (!tab) throw Error('Missing tab');
  tab.props.onPress();
}
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  useCollectStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
});
it('virtualizes a 200-person subject instead of mounting the whole staff tree', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<InfoScreen />);
  });
  await Renderer.act(async () => select(tree, '制作人员'));
  expect(
    tree.root.findAllByProps({ children: '人员0' }).length,
  ).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ children: '人员199' })).toHaveLength(0);
  expect(
    tree.root.findAll(
      node =>
        typeof node.props.children === 'string' &&
        /^人员\d+$/.test(node.props.children),
    ).length,
  ).toBeLessThan(40);
  await Renderer.act(async () => tree.unmount());
});
it('restores the source inner offset independently while keeping the outer header collapsed', async () => {
  jest.useFakeTimers();
  const scroll = jest
    .spyOn(FlatList.prototype, 'scrollToOffset')
    .mockImplementation(() => {});
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<InfoScreen />);
  });
  await Renderer.act(async () => select(tree, '制作人员'));
  await Renderer.act(async () => jest.advanceTimersByTimeAsync(50));
  await Renderer.act(async () =>
    tree.root
      .findByType(FlatList)
      .props.onScroll({ nativeEvent: { contentOffset: { y: 908 } } }),
  );
  await Renderer.act(async () => select(tree, '概览'));
  await Renderer.act(async () => jest.advanceTimersByTimeAsync(50));
  expect(scroll).toHaveBeenLastCalledWith({ offset: 308, animated: false });
  await Renderer.act(async () => select(tree, '制作人员'));
  await Renderer.act(async () => jest.advanceTimersByTimeAsync(50));
  expect(scroll).toHaveBeenLastCalledWith({ offset: 908, animated: false });
  await Renderer.act(async () => tree.unmount());
  scroll.mockRestore();
});
it('uses the Source warning and status-only remote ordering from the detail collection control', async () => {
  jest.useFakeTimers();
  useSettingsStore.getState().set('bangumiAccessToken', 'info-test');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSourceBangumiConnection.setState({
    verifiedToken: 'info-test',
    username: 'user',
  });
  useCollectStore.setState({
    items: [{ bangumi: mockItem, type: 1, updatedAt: 100 }],
    changes: {},
  });
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({ ok: false, status: 503 } as Response);
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <InfoScreen />
        <PageOverlayHost />
      </>,
    );
  });
  const change = tree.root.findByType(InfoHeaderCard).props.onCollect;
  const press = (label: string) =>
    tree.root
      .findAllByProps({ accessibilityLabel: label })
      .find(n => typeof n.props.onPress === 'function')!
      .props.onPress();
  await Renderer.act(async () => change(0));
  expect(
    tree.root.findAllByProps({ children: 'Bangumi 不支持删除收藏' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => press('取消'));
  expect(fetch).not.toHaveBeenCalled();
  expect(useCollectStore.getState().getCollectType(1)).toBe(1);
  await Renderer.act(async () => change(0));
  await Renderer.act(async () => press('标记为抛弃'));
  await Renderer.act(async () => jest.runAllTimersAsync());
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ type: 5 });
  expect(useCollectStore.getState().getCollectType(1)).toBe(1);
  await Renderer.act(async () => tree.unmount());
});

jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);

jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: (config: unknown) => config,
}));
