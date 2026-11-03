import React from 'react';
import Renderer from 'react-test-renderer';
import { FlatList, TextInput } from 'react-native';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { HistoryRecordTile } from '@/components/HistoryRecordTile';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { useHistoryStore } from '@/stores/history-store';
import { parseBangumiItem } from '@/types/bangumi';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    addListener: () => () => {},
    goBack: jest.fn(),
    push: jest.fn(),
  }),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/collector', () => ({
  useCollector: () => ({ getRuleEngine: () => ({ fetchRoads: jest.fn() }) }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/ScreenHeader', () => {
  const View = require('react-native').View;
  return {
    ScreenHeader: ({ right }: { right: React.ReactNode }) => (
      <View>{right}</View>
    ),
  };
});
jest.mock('@/components/HistoryRecordTile', () => {
  const View = require('react-native').View;
  return {
    HistoryRecordTile: ({ entry }: { entry: { id: string } }) => (
      <View testID={entry.id} />
    ),
    HistoryIcon: () => null,
  };
});
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
function press(tree: Renderer.ReactTestRenderer, label: string) {
  const node = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(value => typeof value.props.onPress === 'function');
  if (!node) throw Error(`Missing ${label}`);
  node.props.onPress();
}
afterEach(() => {
  jest.restoreAllMocks();
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
});
it('virtualizes dated history rows and resets both search and source when viewing all records', async () => {
  useHistoryStore.setState({
    items: Array.from({ length: 200 }, (_, id) => ({
      id: `source:${id}::online`,
      bangumi: parseBangumiItem({ id, name: `条目${id}` }),
      pluginName: 'source',
      episodeIndex: 0,
      episodeName: '第1集',
      episodeHref: 'https://example.test/video',
      roadIndex: 0,
      progressMs: 0,
      lastWatchTime: new Date(2026, 9, 27).getTime(),
    })),
  });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<HistoryScreen />);
  });
  expect(
    tree.root.findAllByProps({ testID: 'source:199::online' }),
  ).toHaveLength(0);
  expect(
    tree.root.findAll(
      node =>
        typeof node.props.testID === 'string' &&
        node.props.testID.startsWith('source:'),
    ).length,
  ).toBeLessThan(40);
  await Renderer.act(async () =>
    tree.root.findByType(TextInput).props.onChangeText('无匹配'),
  );
  await Renderer.act(async () => press(tree, '缓存'));
  expect(tree.root.findByType(FlatList).props.data).toEqual([]);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '查看全部记录' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => press(tree, '查看全部记录'));
  expect(tree.root.findByType(TextInput).props.value).toBe('');
  expect(
    tree.root
      .findByType(FlatList)
      .props.data.filter((row: { entry?: unknown }) => row.entry),
  ).toHaveLength(200);
  expect(
    tree.root
      .findAllByProps({ accessibilityLabel: '全部' })
      .some(node => node.props.accessibilityState?.selected),
  ).toBe(true);
  await Renderer.act(async () => tree.unmount());
});
it('history state action waits for remote success and prevents duplicate same-row requests', async () => {
  const bangumi = parseBangumiItem({ id: 42, name: '状态测试' });
  useHistoryStore.setState({
    items: [
      {
        id: 'source:42',
        bangumi,
        pluginName: 'source',
        episodeIndex: 0,
        episodeName: '第1集',
        episodeHref: 'https://example.test/video',
        roadIndex: 0,
        progressMs: 0,
        lastWatchTime: Date.now(),
      },
    ],
    changes: {},
  });
  useCollectStore.setState({
    items: [{ bangumi, type: 1, updatedAt: 10 }],
    changes: {},
  });
  useSettingsStore.getState().set('bangumiAccessToken', 'history-state');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSourceBangumiConnection.setState({
    verifiedToken: 'history-state',
    username: 'user',
  });
  let release!: (r: Response) => void;
  const gate = new Promise<Response>(done => (release = done));
  const fetch = jest.spyOn(globalThis, 'fetch').mockReturnValue(gate);
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<HistoryScreen />);
  });
  const action = tree.root.findByType(HistoryRecordTile).props.onCollect;
  await Renderer.act(async () => {
    action(4);
    action(4);
  });
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  expect(tree.root.findByType(HistoryRecordTile).props.collectBusy).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ type: 2 });
  await Renderer.act(async () =>
    release({ ok: false, status: 503 } as Response),
  );
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  expect(tree.root.findByType(HistoryRecordTile).props.collectBusy).toBe(false);
  await Renderer.act(async () => tree.unmount());
});
