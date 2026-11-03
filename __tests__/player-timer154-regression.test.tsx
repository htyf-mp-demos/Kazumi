import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { Choices } from '@/components/Ui';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { VideoPlayer } from '@/components/VideoPlayer';
import { parseBangumiItem } from '@/types/bangumi';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
const mockPause = jest.fn(),
  mockResume = jest.fn(),
  mockPip = jest.fn();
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
        () => ({
          seek: jest.fn(),
          resume: mockResume,
          pause: mockPause,
          pictureInPicture: mockPip,
        }),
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
jest.mock('@/components/AppSheet', () => ({
  AppSheet: (p: any) => (p.visible ? <MockView>{p.children}</MockView> : null),
}));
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
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  useHistoryStore.setState({ items: [], changes: {} });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(entry.id);
  jest.useRealTimers();
});
test('timer expiry pauses and opens the original repeat/close dialog', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onTools(),
  );
  const timer = tree.root
    .findAllByType(Choices)
    .find(n => n.props.options.some((v: { value: number }) => v.value === 15))!;
  await Renderer.act(async () => timer.props.onChange(15));
  await Renderer.act(async () => jest.advanceTimersByTime(15 * 60000));
  expect(sourceDialogRoutes.getSnapshot().length).toBeGreaterThan(0);
});

test('disposing the playback page cancels the timer and its expiry ownership', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onTools(),
  );
  const timer = tree.root
    .findAllByType(Choices)
    .find(n => n.props.options.some((v: { value: number }) => v.value === 15))!;
  await Renderer.act(async () => timer.props.onChange(15));
  expect(
    require('@/services/source-timed-shutdown').sourceTimedShutdown.getSnapshot()
      .minutes,
  ).toBe(15);
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => jest.advanceTimersByTime(15 * 60000));
  expect(
    require('@/services/source-timed-shutdown').sourceTimedShutdown.getSnapshot()
      .active,
  ).toBe(false);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(0);
});

test('remote menu action pauses until its own sheet closes, then resumes original playback', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onPlayingChange(true),
  );
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onMoreAction('cast'),
  );
  expect(mockPause).toHaveBeenCalledTimes(1);
  const sheet = tree.root.findByType(require('@/components/AppSheet').AppSheet);
  expect(sheet.props.title).toBe('远程投屏');
  await Renderer.act(async () => sheet.props.onClose());
  expect(mockResume).toHaveBeenCalledTimes(1);
});

test('video-info compatibility retains healthy playback tools until their Source HUD ports are complete', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onMoreAction('info'),
  );
  const { Action } = require('@/components/Ui');
  const labels = tree.root.findAllByType(Action).map(n => n.props.label);
  expect(labels).toEqual(
    expect.arrayContaining(['画中画', '截图', '下载管理', '弹幕设置']),
  );
  await Renderer.act(async () =>
    tree.root
      .findAllByType(Action)
      .find(n => n.props.label === '画中画')!
      .props.onPress(),
  );
  expect(mockPip).toHaveBeenCalledTimes(1);
});
