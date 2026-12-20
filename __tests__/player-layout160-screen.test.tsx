import Renderer from 'react-test-renderer';
import { StatusBar, View as MockView } from 'react-native';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { PlayerContentTabs } from '@/components/PlayerEpisodes';
import { VideoPlayer } from '@/components/VideoPlayer';
import { parseBangumiItem } from '@/types/bangumi';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { configureDownloadRuleProvider } from '@/services/download-rule-policy';
import { Action, Body, Choices } from '@/components/Ui';
import { offlinePlaybackParams } from '@/services/history-playback';
import * as downloadManager from '@/services/download-manager';
import * as playerOrientation from '@/services/player-orientation';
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
const mockPlayerMounts = jest.fn(),
  mockPlayerUnmounts = jest.fn();
const mockNavListeners = new Map<string, (event: any) => void>();
let mockFocused = true;
const mockEngine = {
    resolveVideo: jest.fn(async () => ({
      url: 'https://fixture.test/two.mp4',
      headers: {},
    })),
    cancelResolve: jest.fn(),
  },
  mockNav = {
    addListener: (name: string, listener: (event: any) => void) => {
      mockNavListeners.set(name, listener);
      return () => {
        if (mockNavListeners.get(name) === listener) mockNavListeners.delete(name);
      };
    },
    goBack: jest.fn(),
    dispatch: jest.fn(),
    getState: () => ({ key: 'root-stack' }),
    isFocused: () => mockFocused,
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
  useRoute: () => ({ key: 'player-route', params: mockParams }),
  useIsFocused: () => mockFocused,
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
      React.useEffect(() => {
        mockPlayerMounts();
        return () => mockPlayerUnmounts();
      }, []);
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
jest.mock('@/components/AppSheet', () => ({
  AppSheet: (props: any) => props.visible ? <MockView>{props.children}</MockView> : null,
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
  mockNavListeners.clear();
  mockFocused = true;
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
  configureDownloadRuleProvider();
  mockParams.videoUrl = 'https://fixture.test/one.mp4';
  useSettingsStore.getState().reset();
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {} });
});
test('landscape uses original filled window with a closed episode overlay instead of persistent tabs', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const player = tree.root.findByType(VideoPlayer).props;
  expect(player.fillsWindow).toBe(true);
  expect(typeof player.onToggleSidePanel).toBe('function');
  expect(tree.root.findAllByType(PlayerContentTabs)).toHaveLength(0);
  await Renderer.act(async () => player.onToggleSidePanel());
  const header = tree.root.findByType(PlayerContentTabs);
  expect(typeof header.props.onClose).toBe('function');
  await Renderer.act(async () => header.props.onClose());
  expect(tree.root.findAllByType(PlayerContentTabs)).toHaveLength(0);
  expect(tree.root.findByType(VideoPlayer).props.fillsWindow).toBe(true);
});
test('large portrait windows retain the original16:9 player and ordinary tabs', async () => {
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 1080, height: 1500, scale: 1, fontScale: 1 });
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const player = tree.root.findByType(VideoPlayer).props;
  expect(player.fillsWindow).toBe(false);
  expect(player.onToggleSidePanel).toBeUndefined();
  expect(tree.root.findByType(PlayerContentTabs).props.onClose).toBeUndefined();
  expect(tree.root.findAllByType(PlayerContentTabs)).toHaveLength(1);
});

test('natural landscape hides the status bar and portrait restores it without reloading playback', async () => {
  mockParams.videoUrl = '';
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  expect(tree.root.findByType(StatusBar).props.hidden).toBe(true);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => {
    jest.mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    tree.update(<PlayerScreen />);
  });
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
});

test('leaving after fullscreen exit leaves portrait restoration in charge of the host lock', async () => {
  const lock = jest.spyOn(playerOrientation, 'lockPlayerLandscape').mockResolvedValue(undefined);
  const restore = jest.spyOn(playerOrientation, 'restorePlayerPortrait').mockResolvedValue(undefined);
  const unlock = jest.spyOn(playerOrientation, 'unlockPlayerOrientations').mockResolvedValue(undefined);
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  expect(lock).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onBack());
  expect(restore).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onBack());
  expect(mockNav.dispatch).toHaveBeenCalledWith({
    type: 'GO_BACK', source: 'player-route', target: 'root-stack',
  });
  await Renderer.act(async () => tree.unmount());
  expect(unlock).not.toHaveBeenCalled();
});

test('a return callback queued by the covered player cannot pop the source drawer', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const back = tree.root.findByType(VideoPlayer).props.onBack;
  mockFocused = false;
  await Renderer.act(async () => back());
  expect(mockNav.goBack).not.toHaveBeenCalled();
  expect(mockNav.dispatch).not.toHaveBeenCalled();
});

test('leaving while still in fullscreen releases the landscape lock', async () => {
  jest.spyOn(playerOrientation, 'lockPlayerLandscape').mockResolvedValue(undefined);
  const unlock = jest.spyOn(playerOrientation, 'unlockPlayerOrientations').mockResolvedValue(undefined);
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  await Renderer.act(async () => tree.unmount());
  expect(unlock).toHaveBeenCalledTimes(1);
});

test('a back action during portrait restoration waits before revealing the source drawer', async () => {
  jest.spyOn(playerOrientation, 'lockPlayerLandscape').mockResolvedValue(undefined);
  let finishPortrait!: () => void;
  jest.spyOn(playerOrientation, 'restorePlayerPortrait').mockImplementation(
    () => new Promise<void>(resolve => { finishPortrait = resolve; }),
  );
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onBack());
  const action = { type: 'GO_BACK' };
  const preventDefault = jest.fn();
  await Renderer.act(async () => {
    const listener = mockNavListeners.get('beforeRemove');
    listener?.({ data: { action }, preventDefault });
    listener?.({ data: { action }, preventDefault });
  });
  expect(preventDefault).toHaveBeenCalledTimes(2);
  expect(mockNav.dispatch).not.toHaveBeenCalled();
  await Renderer.act(async () => finishPortrait());
  expect(mockNav.dispatch).toHaveBeenCalledTimes(1);
  expect(mockNav.dispatch).toHaveBeenCalledWith({
    ...action, source: 'player-route', target: 'root-stack',
  });
});

test('picture-in-picture retains the previous status-bar preference until focus or normal metrics return', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  expect(tree.root.findByType(StatusBar).props.hidden).toBe(true);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onPictureInPictureChange(true));
  await Renderer.act(async () => {
    jest.mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 200, height: 300, scale: 1, fontScale: 1 });
    tree.update(<PlayerScreen />);
  });
  expect(tree.root.findByType(StatusBar).props.hidden).toBe(true);
  mockFocused = false;
  await Renderer.act(async () => tree.update(<PlayerScreen />));
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  mockFocused = true;
  await Renderer.act(async () => tree.update(<PlayerScreen />));
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onPictureInPictureChange(false));
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
});

test('picture-in-picture retains visible status bars until it exits', async () => {
  jest.mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onPictureInPictureChange(true));
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  expect(tree.root.findAllByType(StatusBar)).toHaveLength(0);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onPictureInPictureChange(false));
  expect(tree.root.findByType(StatusBar).props.hidden).toBe(true);
});

test('fullscreen and rotation do not resolve again or replace the current player', async () => {
  mockParams.videoUrl = '';
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerMounts).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(VideoPlayer).props.uri).toBe(
    'https://fixture.test/two.mp4',
  );
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onFullscreen(),
  );
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerMounts).toHaveBeenCalledTimes(1);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    jest
      .mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    tree.update(<PlayerScreen />);
  });
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerMounts).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onFullscreen(),
  );
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerMounts).toHaveBeenCalledTimes(1);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
});

test('fullscreen and layout updates keep unchanged native track selections stable', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const original = tree.root.findByType(VideoPlayer).props;
  await Renderer.act(async () => original.onFullscreen());
  let current = tree.root.findByType(VideoPlayer).props;
  expect(current.audioTrack).toBe(original.audioTrack);
  expect(current.textTrack).toBe(original.textTrack);
  expect(current.videoTrack).toBe(original.videoTrack);
  await Renderer.act(async () => {
    jest.mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    tree.update(<PlayerScreen />);
  });
  current = tree.root.findByType(VideoPlayer).props;
  expect(current.audioTrack).toBe(original.audioTrack);
  expect(current.textTrack).toBe(original.textTrack);
  expect(current.videoTrack).toBe(original.videoTrack);
});

test('selecting an audio track updates only the changed native selection', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => {
    const player = tree.root.findByType(VideoPlayer).props;
    player.onLoad({ duration: 120, audioTracks: [{ index: 2, title: '日本語' }] });
    player.onTools();
  });
  const before = tree.root.findByType(VideoPlayer).props;
  const audio = tree.root.findAllByType(Choices).find(choice =>
    choice.props.options.some((option: { label: string }) => option.label === '日本語'),
  );
  expect(audio).toBeDefined();
  await Renderer.act(async () => audio!.props.onChange(2));
  const after = tree.root.findByType(VideoPlayer).props;
  expect(after.audioTrack).toMatchObject({ type: 'index', value: 2 });
  expect(after.audioTrack).not.toBe(before.audioTrack);
  expect(after.textTrack).toBe(before.textTrack);
  expect(after.videoTrack).toBe(before.videoTrack);
});

test('multiple native audio options remain selectable across fullscreen without replacing the playback session', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => {
    const player = tree.root.findByType(VideoPlayer).props;
    player.onLoad({ duration: 120, audioTracks: [
      { index: 0, title: 'English commentary', language: 'en' },
      { index: 1, title: '日语原声', language: 'ja' },
    ] });
    player.onTools();
  });
  const before = tree.root.findByType(VideoPlayer).props;
  const resolves = mockEngine.resolveVideo.mock.calls.length;
  const audio = tree.root.findAllByType(Choices).find(choice =>
    choice.props.options.some((option: { label: string }) => option.label === '日语原声'),
  );
  expect(audio!.props.options).toEqual(expect.arrayContaining([
    { label: 'English commentary', value: 0 }, { label: '日语原声', value: 1 },
  ]));
  await Renderer.act(async () => audio!.props.onChange(0));
  expect(tree.root.findByType(VideoPlayer).props.audioTrack).toMatchObject({ type: 'index', value: 0 });
  await Renderer.act(async () => audio!.props.onChange(1));
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  const after = tree.root.findByType(VideoPlayer).props;
  expect(after.audioTrack).toMatchObject({ type: 'index', value: 1 });
  expect(after.playbackSession).toBe(before.playbackSession);
  expect(after.uri).toBe(before.uri);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(resolves);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
});

test('native subtitle selection and disabling preserve audio and the playback session', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  await Renderer.act(async () => {
    const player = tree.root.findByType(VideoPlayer).props;
    player.onLoad({ duration: 120, audioTracks: [{ index: 1, title: '日语原声' }],
      textTracks: [{ index: 0, title: '中文' }, { index: 1, title: 'English' }] });
    player.onTools();
  });
  const choices = tree.root.findAllByType(Choices);
  const audio = choices.find(choice => choice.props.options.some((option: { label: string }) => option.label === '日语原声'))!;
  const subtitles = choices.find(choice => choice.props.options.some((option: { label: string }) => option.label === '中文'))!;
  const before = tree.root.findByType(VideoPlayer).props;
  const resolves = mockEngine.resolveVideo.mock.calls.length;
  await Renderer.act(async () => audio.props.onChange(1));
  await Renderer.act(async () => subtitles.props.onChange(0));
  expect(tree.root.findByType(VideoPlayer).props.textTrack).toMatchObject({ type: 'index', value: 0 });
  await Renderer.act(async () => subtitles.props.onChange(1));
  expect(tree.root.findByType(VideoPlayer).props.textTrack).toMatchObject({ type: 'index', value: 1 });
  await Renderer.act(async () => subtitles.props.onChange(-2));
  const after = tree.root.findByType(VideoPlayer).props;
  expect(after.textTrack).toMatchObject({ type: 'disabled' });
  expect(after.audioTrack).toMatchObject({ type: 'index', value: 1 });
  expect(after.playbackSession).toBe(before.playbackSession);
  expect(after.uri).toBe(before.uri);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(resolves);
});

test('fullscreen title includes the current episode and updates when changing episodes', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  expect(tree.root.findByType(VideoPlayer).props.title).toBe(' 状态测试 [第1集]');
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
  expect(tree.root.findByType(VideoPlayer).props.title).toBe(' 状态测试 [第2集]');
});

test('standalone fullscreen uses the native orientation bridge without restarting resolution', async () => {
  mockParams.videoUrl = '';
  const bridge = {
    lockToLandscapeLeft: jest.fn(async () => undefined),
    unlockAllOrientations: jest.fn(async () => undefined),
  };
  const nativeModules = require('react-native').NativeModules;
  nativeModules.KazumiDebugOrientation = bridge;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
    expect(bridge.lockToLandscapeLeft).toHaveBeenCalledTimes(1);
    expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
    expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
    expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
    expect(mockPlayerUnmounts).not.toHaveBeenCalled();
  } finally {
    delete nativeModules.KazumiDebugOrientation;
  }
});

test('exiting fullscreen requests portrait through the native module without restarting playback', async () => {
  const portrait = jest.fn();
  const nativeModules = require('react-native').NativeModules;
  nativeModules.Orientation = { lockToLandscapeLeft: jest.fn(), lockToPortrait: portrait, unlockAllOrientations: jest.fn() };
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const before = tree.root.findByType(VideoPlayer).props;
  await Renderer.act(async () => before.onFullscreen());
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  expect(portrait).toHaveBeenCalledTimes(1);
  const after = tree.root.findByType(VideoPlayer).props;
  expect(after.fullscreen).toBe(false);
  expect(after.playbackSession).toBe(before.playbackSession);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
  delete nativeModules.Orientation;
});

test.each(['GO_BACK', 'POP'])('navigation %s first exits fullscreen without leaving the player', async action => {
  jest.spyOn(playerOrientation, 'restorePlayerPortrait').mockResolvedValue(undefined);
  mockParams.videoUrl = '';
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  expect(tree.root.findByType(VideoPlayer).props.fullscreen).toBe(true);
  const preventDefault = jest.fn();
  await Renderer.act(async () => {
    const listener = mockNavListeners.get('beforeRemove');
    listener?.({ data: { action: { type: action } }, preventDefault });
  });
  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(VideoPlayer).props.fullscreen).toBe(false);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
  const secondPrevent = jest.fn();
  await Renderer.act(async () => mockNavListeners.get('beforeRemove')?.({
    data: { action: { type: action } }, preventDefault: secondPrevent,
  }));
  expect(secondPrevent).not.toHaveBeenCalled();
});

test('route reset can remove the fullscreen player', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onFullscreen());
  const preventDefault = jest.fn();
  await Renderer.act(async () => mockNavListeners.get('beforeRemove')?.({
    data: { action: { type: 'RESET' } }, preventDefault,
  }));
  expect(preventDefault).not.toHaveBeenCalled();
});

test('switching fullscreen while the episode is resolving keeps the in-flight request', async () => {
  mockParams.videoUrl = '';
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  let finish!: (result: {
    url: string;
    headers: Record<string, string>;
  }) => void;
  const response = new Promise<{
    url: string;
    headers: Record<string, string>;
  }>(resolve => {
    finish = resolve;
  });
  mockEngine.resolveVideo.mockImplementationOnce(() => response);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(VideoPlayer).props.resolving).toBe(true);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onFullscreen(),
  );
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
  expect(mockPlayerMounts).toHaveBeenCalledTimes(1);
  expect(mockPlayerUnmounts).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    finish({ url: 'https://fixture.test/resolved.m3u8', headers: {} }),
  );
  expect(tree.root.findByType(VideoPlayer).props.uri).toBe(
    'https://fixture.test/resolved.m3u8',
  );
  expect(tree.root.findByType(VideoPlayer).props.resolving).toBe(false);
  expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
});

test.each([
  { label: 'direct media', direct: true, ruleAgent: '', captured: {} },
  {
    label: 'resolved media with browser agent',
    direct: false,
    ruleAgent: '',
    captured: { 'uSeR-AgEnT': 'Browser-Agent', 'X-Playback-Key': 'key' },
  },
  {
    label: 'resolved media with a rule agent',
    direct: false,
    ruleAgent: 'Rule-Agent',
    captured: { 'user-agent': 'Browser-Agent', 'X-Playback-Key': 'key' },
  },
])(
  'online playback chooses the Source media user agent: $label',
  async ({ direct, ruleAgent, captured }) => {
    const agents = require('@/collector/http/headers');
    const randomAgent = jest
      .spyOn(agents, 'getRandomUserAgent')
      .mockReturnValue('Selected-Playback-UA');
    mockParams.videoUrl = direct ? 'https://fixture.test/one.mp4' : '';
    mockParams.rule.userAgent = ruleAgent;
    if (!direct) {
      mockEngine.resolveVideo.mockResolvedValueOnce({
        url: 'https://fixture.test/two.mp4',
        headers: captured,
      });
    }
    try {
      await Renderer.act(async () => {
        tree = Renderer.create(<PlayerScreen />);
      });
      const headers = tree.root.findByType(VideoPlayer).props.headers;
      expect(
        Object.entries(headers).filter(
          ([key]) => key.toLowerCase() === 'user-agent',
        ),
      ).toEqual([['user-agent', ruleAgent || 'Selected-Playback-UA']]);
      expect(randomAgent).toHaveBeenCalledTimes(ruleAgent ? 0 : 1);
      if (!direct) expect(headers['X-Playback-Key']).toBeUndefined();
      await Renderer.act(async () =>
        tree.root.findByType(VideoPlayer).props.onFullscreen(),
      );
      expect(randomAgent).toHaveBeenCalledTimes(ruleAgent ? 0 : 1);
      expect(tree.root.findByType(VideoPlayer).props.headers).toEqual(headers);
    } finally {
      mockParams.rule.userAgent = '';
    }
  },
);

test('offline playback does not add an HTTP user agent', async () => {
  const agents = require('@/collector/http/headers');
  const randomAgent = jest.spyOn(agents, 'getRandomUserAgent');
  jest
    .spyOn(require('@/services/offline-hls'), 'prepareOfflinePlaybackUri')
    .mockResolvedValue('file:///fixture/video.mp4');
  mockParams.episodeHref = 'file:///fixture/video.mp4';
  mockParams.videoUrl = '';
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    expect(tree.root.findByType(VideoPlayer).props.headers).toEqual({});
    expect(randomAgent).not.toHaveBeenCalled();
  } finally {
    mockParams.episodeHref = 'https://fixture.test/1';
  }
});

test('downloading the current episode preserves its page, road, and current rule policy', async () => {
  const enqueue = jest.spyOn(downloadManager, 'enqueueDownload')
    .mockReturnValue('download-id');
  const originalRoad = mockParams.roadIndex;
  const originalEpisode = mockParams.episodeIndex;
  mockParams.roads.push({
    name: '线路二', data: ['https://fixture.test/b1', 'https://fixture.test/b2'],
    identifier: ['第一集', '第二集'],
  });
  mockParams.roadIndex = 1;
  mockParams.episodeIndex = 1;
  configureDownloadRuleProvider(() => ({
    userAgent: 'Current-Rule-UA', referer: 'https://current.test/', adBlocker: true,
  }));
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onTools());
    const download = tree.root.findAllByType(Action).find(node => node.props.label === '下载当前集')!;
    await Renderer.act(async () => download.props.onPress());
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({
      episodePageUrl: 'https://fixture.test/b2', roadIndex: 1, episodeIndex: 1,
      episodeName: '第二集', adBlocker: true,
      headers: { 'user-agent': 'Current-Rule-UA', referer: 'https://current.test/' },
    }));
    const saved = {
      ...enqueue.mock.calls[0][0], id: 'download-id', state: 'complete' as const,
      progress: 1, bytes: 10, createdAt: 1, localUri: 'file:///fixture/video.mp4',
    };
    const offline = offlinePlaybackParams(saved, [saved], [{ ...mockParams.rule, name: 'source' }]);
    expect(offline.offlineEpisodePageUrls).toEqual(['https://fixture.test/b2']);
    expect(offline.offlineEpisodeRoads).toEqual([1]);
  } finally {
    mockParams.roadIndex = originalRoad;
    mockParams.episodeIndex = originalEpisode;
    mockParams.roads.pop();
  }
});

test('current-episode download reports a removed rule without creating a task', async () => {
  const enqueue = jest.spyOn(downloadManager, 'enqueueDownload');
  configureDownloadRuleProvider(() => undefined);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onTools());
  const download = tree.root.findAllByType(Action).find(node => node.props.label === '下载当前集')!;
  await Renderer.act(async () => download.props.onPress());
  expect(enqueue).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(Body).some(node => node.props.children === '找不到插件 source')).toBe(true);
});

test('online media does not forward headers captured from a playback page', async () => {
  const originalReferer = mockParams.rule.referer;
  mockParams.rule.referer = 'https://rule.test/';
  mockParams.videoUrl = '';
  jest
    .spyOn(require('@/collector/http/headers'), 'getRandomUserAgent')
    .mockReturnValue('Selected-Playback-UA');
  mockEngine.resolveVideo.mockResolvedValueOnce({
    url: 'https://fixture.test/two.mp4',
    headers: {
      Cookie: 'session=fixture',
      Origin: 'https://page.test',
      'X-Playback-Key': 'key',
      Referer: 'https://page.test/',
      'User-Agent': 'Browser-Agent',
    },
  });
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    expect(tree.root.findByType(VideoPlayer).props.headers).toEqual({
      'user-agent': 'Selected-Playback-UA',
      referer: 'https://rule.test/',
    });
  } finally {
    mockParams.rule.referer = originalReferer;
  }
});

test.each([
  { direct: true, referer: '', captured: {} },
  { direct: true, referer: 'https://rule.test/', captured: {} },
  {
    direct: false,
    referer: '',
    captured: { ReFeReR: 'https://captured.test/', 'X-Playback-Key': 'key' },
  },
  {
    direct: false,
    referer: 'https://rule.test/',
    captured: { REFERER: 'https://captured.test/', 'X-Playback-Key': 'key' },
  },
])(
  'online playback uses only the rule referer: $direct $referer',
  async ({ direct, referer, captured }) => {
    const originalReferer = mockParams.rule.referer;
    const originalBase = mockParams.rule.baseUrl;
    mockParams.rule.referer = referer;
    mockParams.rule.baseUrl = 'https://base.test/';
    mockParams.videoUrl = direct ? 'https://fixture.test/one.mp4' : '';
    if (!direct)
      mockEngine.resolveVideo.mockResolvedValueOnce({
        url: 'https://fixture.test/two.mp4',
        headers: captured,
      });
    try {
      await Renderer.act(async () => {
        tree = Renderer.create(<PlayerScreen />);
      });
      const headers = tree.root.findByType(VideoPlayer).props.headers;
      const referers = Object.entries(headers).filter(
        ([key]) => key.toLowerCase() === 'referer',
      );
      expect(referers).toEqual(referer ? [['referer', referer]] : []);
      if (!direct) expect(headers['X-Playback-Key']).toBeUndefined();
    } finally {
      mockParams.rule.referer = originalReferer;
      mockParams.rule.baseUrl = originalBase;
    }
  },
);

test('each successful online episode selects its own playback user agent', async () => {
  const agents = require('@/collector/http/headers');
  const randomAgent = jest
    .spyOn(agents, 'getRandomUserAgent')
    .mockReturnValueOnce('Episode-One-UA')
    .mockReturnValueOnce('Episode-Two-UA');
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  expect(tree.root.findByType(VideoPlayer).props.headers['user-agent']).toBe(
    'Episode-One-UA',
  );
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onNext(),
  );
  expect(tree.root.findByType(VideoPlayer).props.headers['user-agent']).toBe(
    'Episode-Two-UA',
  );
  expect(randomAgent).toHaveBeenCalledTimes(2);
});
