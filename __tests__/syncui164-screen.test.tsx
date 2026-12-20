jest.mock('@/components/SourceSyncplaySheet', () => ({
  showSourceSyncplaySheet: jest.fn(async () => {}),
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { VideoPlayer } from '@/components/VideoPlayer';
import { parseBangumiItem } from '@/types/bangumi';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
const mockItem = parseBangumiItem({ id: 42, name: '状态测试' }),
  mockParams = {
    bangumi: mockItem,
    rule: createEmptyPluginRule(),
    pluginName: 'source',
    roadIndex: 0,
    episodeIndex: 0,
    episodeHref: 'https://fixture.test/1',
    videoUrl: 'https://fixture.test/one.mp4',
    roads: [
      {
        name: '线路',
        data: ['https://fixture.test/1', 'https://fixture.test/2'],
        identifier: ['第1集', '第2集'],
      },
    ],
  };
const mockEngine = {
    resolveVideo: jest.fn(async () => ({
      url: 'https://fixture.test/two.mp4',
      headers: {},
    })),
    cancelResolve: jest.fn(),
  },
  mockNav = {
    addListener: () => () => {},
    goBack: jest.fn(),
    navigate: jest.fn(),
  };
// Native file and preparation boundaries;Source FileIO runs separately in Dart.
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  readFile: jest.fn(async () => ''),
  writeFile: jest.fn(async () => undefined),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaFrameContext: require('react').createContext(null),
  SafeAreaInsetsContext: require('react').createContext({
    top: 62,
    bottom: 34,
    left: 0,
    right: 0,
  }),
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/collector', () => ({
  useCollector: () => ({ getRuleEngine: () => mockEngine }),
}));
jest.mock('@/components/VideoPlayer', () => {
  const React = require('react');
  return {
    VideoPlayer: React.forwardRef((p: any, ref: any) => {
      React.useImperativeHandle(
        ref,
        () => ({ seek: jest.fn(), resume: jest.fn() }),
        [],
      );
      return <MockView testID="player" {...p} />;
    }),
  };
});
jest.mock('@/components/DanmakuSourceSheet', () => ({
  showDanmakuSourceSheet: jest.fn(async () => undefined),
}));
jest.mock('@/components/PlayerEpisodes', () => ({
  PlayerContentTabs: () => null,
  PlayerEpisodes: () => null,
}));
// Discussion rendering has separate owner/route/retention regressions.
jest.mock('@/components/SourceEpisodeComments', () => ({
  SourceEpisodeComments: () => null,
}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('@/components/AppSheet', () => ({ AppSheet: () => null }));
jest.mock('@/components/DownloadEpisodeSheet', () => ({
  DownloadEpisodeSheet: () => null,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 800, height: 400, scale: 1, fontScale: 1 });
  useSettingsStore.getState().reset();
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      bangumiSyncEnable: true,
      bangumiAccessToken: 'player-test',
    },
  });
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({
    items: [{ bangumi: mockItem, type: 1, updatedAt: 100, progress: 2 }],
    changes: {},
  });
  useSourceBangumiConnection.setState({
    verifiedToken: 'player-test',
    username: 'user',
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {} });
});

test('actual player entry routes to Source Syncplay sheets with the current owner and blocks destinations after departure', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const player = tree.root.findByType(VideoPlayer),
    owner = player.props.syncplay;
  expect(owner.getSnapshot()).toEqual({ hasSession: false, room: '', rtt: 0 });
  await Renderer.act(async () => player.props.onMoreAction('sync'));
  const show =
    require('@/components/SourceSyncplaySheet').showSourceSyncplaySheet;
  expect(show).toHaveBeenCalledWith(owner, expect.any(Function));
  const current = show.mock.calls[0][1];
  expect(current()).toBe(true);
  await Renderer.act(async () => tree.unmount());
  expect(current()).toBe(false);
  expect(owner.isDisposed).toBe(true);
});
test('strict effect replay replaces disposed route owner instead of reviving stale connection work', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <React.StrictMode>
        <PlayerScreen />
      </React.StrictMode>,
    );
  });
  const owner = tree.root.findByType(VideoPlayer).props.syncplay;
  expect(owner.isDisposed).toBe(false);
  await Renderer.act(async () => tree.unmount());
  expect(owner.isDisposed).toBe(true);
});
