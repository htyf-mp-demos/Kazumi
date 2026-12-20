import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import * as offlineHls from '@/services/offline-hls';
import { useDownloadStore } from '@/services/download-manager';
import * as downloads from '@/services/download-manager';
import { DownloadEpisodeSheet } from '@/components/DownloadEpisodeSheet';
import { storage } from '@/services/storage';
import { encodeDanmakuCache } from '@/utils/source-danmaku';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { PlayerContentTabs } from '@/components/PlayerEpisodes';
import * as episodeComments from '@/services/source-episode-comments';
import { VideoPlayer } from '@/components/VideoPlayer';
import { parseBangumiItem } from '@/types/bangumi';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { showDanmakuSourceSheet } from '@/components/DanmakuSourceSheet';
import * as danmakuApi from '@/services/danmaku';
import * as playerHeaders from '@/collector/http/headers';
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
test('passes script road identity to playback and cancels the previous episode', async () => {
  const original = { videoUrl: mockParams.videoUrl, episodeHref: mockParams.episodeHref, roads: mockParams.roads };
  mockParams.videoUrl = '';
  mockParams.episodeHref = 'file://opaque$one';
  mockParams.rule.scriptSource = { format: 'drpy3', code: 'fixture' };
  mockParams.roads = [{ name: '脚本线路', playFlag: 'flag', data: ['file://opaque$one', 'opaque$two'], identifier: ['第1集', '第2集'] } as typeof mockParams.roads[number]];
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    const first = mockEngine.resolveVideo.mock.calls[0] as unknown as [unknown, string, { scriptSelection: unknown; signal: AbortSignal }];
    expect(first[1]).toBe('file://opaque$one');
    expect(first[2].scriptSelection).toEqual({ roads: mockParams.roads, roadIndex: 0, episodeIndex: 0 });
    expect(useHistoryStore.getState().items[0].entryKind).toBe('online');
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
    const second = mockEngine.resolveVideo.mock.calls[1] as unknown as [unknown, string, { scriptSelection: unknown; signal: AbortSignal }];
    expect(first[2].signal.aborted).toBe(true);
    expect(second[1]).toBe('opaque$two');
    expect(second[2].scriptSelection).toEqual({ roads: mockParams.roads, roadIndex: 0, episodeIndex: 1 });
    expect(second[2].signal.aborted).toBe(false);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    delete mockParams.rule.scriptSource;
    Object.assign(mockParams, original);
  }
});
test('queues script downloads with the original line flags and opaque episode IDs', async () => {
  const original = { videoUrl:mockParams.videoUrl, episodeHref:mockParams.episodeHref, roads:mockParams.roads };
  const enqueue = jest.spyOn(downloads, 'enqueueEpisodeDownload').mockReturnValue('fixture');
  mockParams.videoUrl = '';
  mockParams.episodeHref = 'opaque-one';
  mockParams.rule.scriptSource = {format:'drpy3',code:'fixture'};
  const roads = [
    {name:'A',playFlag:'first',data:['opaque-one'],identifier:['第一集']},
    {name:'B',playFlag:'second',data:['opaque-two'],identifier:['第二集']},
  ];
  mockParams.roads = roads;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    await Renderer.act(async () => tree.root.findByType(DownloadEpisodeSheet).props.onStart([0]));
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({
      episodePageUrl:'opaque-one',roadIndex:0,episodeIndex:0,scriptPlayFlags:['first','second'],
    }));
  } finally {
    await Renderer.act(async () => tree?.unmount());
    delete mockParams.rule.scriptSource;
    Object.assign(mockParams, original);
  }
});
test('EOF preserves Source local history/automatic next episode without inventing collection progress edits or full account uploads', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const collection = useCollectStore.getState().items;
  await Renderer.act(async () => {
    const p = tree.root.findByType(VideoPlayer).props;
    p.onLoad({ duration: 8 });
    p.onProgressMs(8000);
    p.onHistoryTick(8000, 8000);
    p.onAutoNext();
  });
  expect(useCollectStore.getState().items).toEqual(collection);
  expect(useCollectStore.getState().changes).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
  expect(useHistoryStore.getState().items[0].episodeIndex).toBe(1);
  // Source resume policy stores zero at EOF, retaining the episode duration.
  expect(useHistoryStore.getState().items[0].progresses?.[0]).toBe(0);
  expect(useHistoryStore.getState().items[0].durations?.[0]).toBe(8000);
  expect(tree.root.findByType(VideoPlayer).props.uri).toBe(
    'https://fixture.test/two.mp4',
  );
});
test('retrying the same resolved URI and switching episodes each publish a distinct playback initialization identity', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const first = tree.root.findByType(VideoPlayer).props.playbackSession;
  const firstOwns =
    tree.root.findByType(VideoPlayer).props.isPlaybackSessionCurrent;
  const firstUri = tree.root.findByType(VideoPlayer).props.uri;
  expect(first).toBeGreaterThan(0);
  expect(typeof firstOwns).toBe('function');
  expect(firstOwns()).toBe(true);
  mockEngine.resolveVideo.mockResolvedValueOnce({ url: firstUri, headers: {} });
  await Renderer.act(async () => {
    const retry = tree.root.findByType(VideoPlayer).props.onRetry();
    expect(firstOwns()).toBe(false);
    await retry;
  });
  const second = tree.root.findByType(VideoPlayer).props.playbackSession;
  expect(tree.root.findByType(VideoPlayer).props.uri).toBe(firstUri);
  expect(second).toBeGreaterThan(first);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onNext(),
  );
  expect(
    tree.root.findByType(VideoPlayer).props.playbackSession,
  ).toBeGreaterThan(second);
});

test('an HLS format hint is cleared when the next episode resolves to another format', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  mockEngine.resolveVideo.mockResolvedValueOnce({
    url: 'https://cdn.test/manifest', headers: {}, format: 'hls',
  } as any);
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onRetry());
  expect(tree.root.findByType(VideoPlayer).props.sourceFormat).toBe('hls');
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
  const player = tree.root.findByType(VideoPlayer).props;
  expect(player.uri).toBe('https://fixture.test/two.mp4');
  expect(player.sourceFormat).toBeUndefined();
});

test('does not expose a new episode URI if preparing its request headers fails', async () => {
  const previousAgent = mockParams.rule.userAgent;
  mockParams.rule.userAgent = 'previous-agent';
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    expect(tree.root.findByType(VideoPlayer).props.headers['user-agent']).toBe('previous-agent');
    mockParams.rule.userAgent = '';
    const agent = jest.spyOn(playerHeaders, 'getRandomUserAgent').mockImplementation(() => {
      throw new Error('user agent unavailable');
    });
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
    const player = tree.root.findByType(VideoPlayer).props;
    expect(player.uri).toBe('');
    expect(player.error).toContain('user agent unavailable');
    agent.mockReturnValue('next-agent');
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onRetry());
    expect(tree.root.findByType(VideoPlayer).props).toMatchObject({
      uri: 'https://fixture.test/two.mp4',
      headers: { 'user-agent': 'next-agent' },
      error: '',
    });
  } finally {
    mockParams.rule.userAgent = previousAgent;
  }
});
test('switching from pending online parsing to an offline episode cancels the pending parser', async () => {
  let finish!: (value: { url: string; headers: Record<string, string> }) => void;
  mockEngine.resolveVideo.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  jest.spyOn(offlineHls, 'prepareOfflinePlaybackUri').mockResolvedValue('file:///offline/three.mp4');
  mockParams.roads[0].data.push('file:///offline/three.mp4');
  mockParams.roads[0].identifier.push('第3集');
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
    expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
    mockEngine.cancelResolve.mockClear();
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onNext());
    expect(mockEngine.cancelResolve).toHaveBeenCalledTimes(1);
    expect(tree.root.findByType(VideoPlayer).props.uri).toBe('file:///offline/three.mp4');
    await Renderer.act(async () => finish({ url: 'https://cdn.test/stale.mp4', headers: {} }));
    expect(tree.root.findByType(VideoPlayer).props.uri).toBe('file:///offline/three.mp4');
  } finally {
    mockParams.roads[0].data.pop();
    mockParams.roads[0].identifier.pop();
  }
});
test('player collection control uses Source status-only remote-before-local behavior and retains local state after failure', async () => {
  let release!: (r: Response) => void;
  const gate = new Promise<Response>(done => (release = done));
  const fetch = jest.spyOn(globalThis, 'fetch').mockReturnValue(gate);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onCollect(4),
  );
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ type: 2 });
  await Renderer.act(async () =>
    release({ ok: false, status: 503 } as Response),
  );
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
});
test('empty disabled HUD opens the dedicated Source sheet;loaded explicit toggles clear the canvas and persist the default', async () => {
  const entries = [
    { time: 1, type: 1, color: '#ffffff', text: '手动', source: 'owned' },
  ];
  jest.spyOn(danmakuApi, 'fetchDanmaku').mockResolvedValue(entries);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  expect(showDanmakuSourceSheet).toHaveBeenCalledTimes(1);
  const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
  expect(options).toMatchObject({ bangumiId: 42, initialKeyword: '状态测试' });
  await Renderer.act(async () => {
    expect(await options.loadEpisode(9)).toBe(true);
    options.onApplied(true);
  });
  const generation =
    tree.root.findByType(VideoPlayer).props.canvasClearGeneration;
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  expect(tree.root.findByType(VideoPlayer).props.danmakuEnabled).toBe(false);
  expect(useSettingsStore.getState().settings.danmakuEnabledByDefault).toBe(
    false,
  );
  expect(
    tree.root.findByType(VideoPlayer).props.canvasClearGeneration,
  ).toBeGreaterThan(generation);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  expect(tree.root.findByType(VideoPlayer).props.danmakuEnabled).toBe(true);
  expect(useSettingsStore.getState().settings.danmakuEnabledByDefault).toBe(
    true,
  );
  expect(showDanmakuSourceSheet).toHaveBeenCalledTimes(1);
});
test('automatic danmaku starts after native init without blocking playback and cannot replace a manual selection', async () => {
  useSettingsStore.getState().set('dandanAppId', 'owned-test');
  useSettingsStore.getState().set('dandanAppKey', 'owned-test-key');
  const automaticEntries = [
    { time: 1, type: 1, color: '#ffffff', text: '自动', source: 'owned' },
  ];
  const manualEntries = [{ ...automaticEntries[0], text: '手动' }];
  let release!: (entries: danmakuApi.DanmakuEntry[]) => void;
  const automatic = jest.spyOn(danmakuApi, 'matchDanmaku').mockReturnValue(
    new Promise(done => {
      release = done;
    }),
  );
  jest.spyOn(danmakuApi, 'fetchDanmaku').mockResolvedValue(manualEntries);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  expect(automatic).not.toHaveBeenCalled();
  expect(tree.root.findByType(VideoPlayer).props.resolving).toBe(false);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onLoad({
      duration: 8,
      currentTime: 0,
      naturalSize: { width: 320, height: 180, orientation: 'landscape' },
      audioTracks: [],
      textTracks: [],
      videoTracks: [],
    }),
  );
  expect(automatic).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType(VideoPlayer).props.resolving).toBe(false);
  expect(tree.root.findByType(VideoPlayer).props.danmakuLoading).toBe(true);
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
  await Renderer.act(async () => {
    await options.loadEpisode(9);
    options.onApplied(true);
  });
  await Renderer.act(async () => release(automaticEntries));
  expect(tree.root.findByType(VideoPlayer).props.danmakuLoading).toBe(false);
  expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual(
    manualEntries,
  );
  expect(useSettingsStore.getState().settings.danmakuEnabledByDefault).toBe(
    false,
  );
});

test.each(['before apply', 'during apply'])(
  'a Source sheet persists with its player controller across episode switches %s',
  async mode => {
    const entries = [
      { time: 1, type: 1, color: '#ffffff', text: '选择', source: 'owned' },
    ];
    let release!: (value: danmakuApi.DanmakuEntry[]) => void;
    jest.spyOn(danmakuApi, 'fetchDanmaku').mockReturnValue(
      new Promise(done => {
        release = done;
      }),
    );
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
    );
    const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
    let selection!: Promise<boolean>;
    if (mode === 'during apply')
      await Renderer.act(async () => {
        selection = options.loadEpisode(9);
      });
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onNext(),
    );
    if (mode === 'before apply')
      await Renderer.act(async () => {
        selection = options.loadEpisode(9);
      });
    await Renderer.act(async () => {
      release(entries);
      expect(await selection).toBe(true);
      options.onApplied(true);
    });
    expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual(entries);
    expect(tree.root.findByType(VideoPlayer).props.danmakuEnabled).toBe(true);
  },
);
test('a retained root sheet cannot fetch or mutate a disposed player controller', async () => {
  const fetch = jest.spyOn(danmakuApi, 'fetchDanmaku').mockResolvedValue([]);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
  await Renderer.act(async () => tree.unmount());
  await expect(options.loadEpisode(9)).rejects.toBeInstanceOf(Error);
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['manual first', 'automatic first'])(
  'the persistent Source controller adds both already-started batches across a switch (%s)',
  async order => {
    useSettingsStore.getState().set('dandanAppId', 'owned-test');
    useSettingsStore.getState().set('dandanAppKey', 'owned-test-key');
    const manual = [
      { time: 1, type: 1, color: '#ffffff', text: '手动批次', source: 'owned' },
    ];
    const automatic = [{ ...manual[0], text: '新集自动批次' }];
    let manualDone!: (value: danmakuApi.DanmakuEntry[]) => void,
      autoDone!: (value: danmakuApi.DanmakuEntry[]) => void;
    jest.spyOn(danmakuApi, 'fetchDanmaku').mockReturnValue(
      new Promise(done => {
        manualDone = done;
      }),
    );
    jest.spyOn(danmakuApi, 'matchDanmaku').mockReturnValue(
      new Promise(done => {
        autoDone = done;
      }),
    );
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
    );
    const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
    let pending!: Promise<boolean>;
    await Renderer.act(async () => {
      pending = options.loadEpisode(9);
    });
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onNext(),
    );
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onLoad({
        duration: 8,
        currentTime: 0,
        naturalSize: { width: 320, height: 180, orientation: 'landscape' },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      }),
    );
    const finishManual = async () => {
      manualDone(manual);
      expect(await pending).toBe(true);
      options.onApplied(true);
    };
    if (order === 'manual first') {
      await Renderer.act(finishManual);
      expect(tree.root.findByType(VideoPlayer).props.danmakuLoading).toBe(true);
      await Renderer.act(async () => autoDone(automatic));
    } else {
      await Renderer.act(async () => autoDone(automatic));
      await Renderer.act(finishManual);
    }
    expect(tree.root.findByType(VideoPlayer).props.danmakuLoading).toBe(false);
    expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual(
      order === 'manual first'
        ? [...manual, ...automatic]
        : [...automatic, ...manual],
    );
  },
);

test('automatic D2 uses the positive title-extracted episode number instead of list position', async () => {
  const saved = mockParams.roads[0].identifier[0];
  mockParams.roads[0].identifier[0] = '第12集';
  const automatic = jest
    .spyOn(danmakuApi, 'matchDanmaku')
    .mockResolvedValue([]);
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () =>
      tree.root.findByType(VideoPlayer).props.onLoad({
        duration: 8,
        naturalSize: { width: 320, height: 180, orientation: 'landscape' },
        audioTracks: [],
        videoTracks: [],
        textTracks: [],
      }),
    );
    expect(automatic.mock.calls[0]?.[1]).toBe(12);
  } finally {
    mockParams.roads[0].identifier[0] = saved;
  }
});
test('manual source application deduplicates each fetched batch using the completion-time setting', async () => {
  const entries = [
    { time: 1, type: 1, color: '#123456', text: 'same', source: 'first' },
    { time: 1.2, type: 1, color: '#ffffff', text: 'same', source: 'second' },
  ];
  let release!: (entries: danmakuApi.DanmakuEntry[]) => void;
  jest.spyOn(danmakuApi, 'fetchDanmaku').mockReturnValue(
    new Promise(done => {
      release = done;
    }),
  );
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
  let pending!: Promise<boolean>;
  await Renderer.act(async () => {
    pending = options.loadEpisode(9);
  });
  await Renderer.act(async () =>
    useSettingsStore.getState().set('danmakuDeduplication', true),
  );
  await Renderer.act(async () => {
    release(entries);
    await pending;
  });
  expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([
    { ...entries[0], text: 'same x2', type: 5, color: '#ffffff' },
  ]);
});
test('manual Source add failure retains its already-appended prefix and rejects the selection', async () => {
  const prefix = {
    time: 1,
    type: 1,
    color: '#ffffff',
    text: 'prefix',
    source: 'first',
  };
  jest
    .spyOn(danmakuApi, 'fetchDanmaku')
    .mockResolvedValue([prefix, { ...prefix, time: NaN, text: 'bad' }]);
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
  );
  const options = jest.mocked(showDanmakuSourceSheet).mock.calls[0][0];
  await Renderer.act(async () => {
    await expect(options.loadEpisode(9)).rejects.toThrow();
  });
  expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([prefix]);
});

test('episode discussion follows the same Source title-extracted episode identity as D2', async () => {
  const saved = mockParams.roads[0].identifier[0];
  mockParams.roads[0].identifier[0] = '第12集';
  const resolve = jest
    .spyOn(episodeComments, 'sourceCommentEpisode')
    .mockResolvedValue({ id: 99, episode: 12, type: 0, name: '', nameCn: '' });
  jest.spyOn(episodeComments, 'sourceEpisodeDiscussion').mockResolvedValue([]);
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerScreen />);
    });
    await Renderer.act(async () =>
      tree.root.findByType(PlayerContentTabs).props.onChange(1),
    );
    expect(resolve).toHaveBeenCalledWith(42, 12);
  } finally {
    mockParams.roads[0].identifier[0] = saved;
  }
});

const offlineEntry = {
  time: 1,
  type: 1,
  color: '#ffffff',
  text: 'offline fallback',
  source: 'owned',
};
function seedOfflineRecord() {
  useDownloadStore.setState({
    tasks: [
      {
        id: 'owned-cache150',
        bangumi: mockItem,
        pluginName: 'source',
        episodeIndex: 0,
        episodeName: '第1集',
        url: 'https://fixture.test/offline.mp4',
        headers: {},
        state: 'complete',
        progress: 1,
        bytes: 8,
        createdAt: 1,
        localPath: '/owned-downloads/original/video.mp4',
        localUri: 'file:///owned-downloads/original/video.mp4',
      },
    ],
  });
  storage.remove('kazumi-danmaku-subject:42:0');
  jest
    .spyOn(offlineHls, 'prepareOfflinePlaybackUri')
    .mockResolvedValue('file:///owned-playback/prepared/index.m3u8');
}
async function readyOffline() {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  await Renderer.act(async () =>
    tree.root.findByType(VideoPlayer).props.onLoad({
      duration: 8,
      naturalSize: { width: 320, height: 180, orientation: 'landscape' },
      audioTracks: [],
      videoTracks: [],
      textTracks: [],
    }),
  );
}
test.each(['switch', 'manual', 'dispose', 'removed'] as const)(
  'Source local fallback persists through%s while live download ownership remains authoritative',
  async mode => {
    const saved = mockParams.videoUrl,
      savedHref = mockParams.episodeHref;
    mockParams.videoUrl = 'file:///owned-downloads/original/video.mp4';
    mockParams.episodeHref = 'file:///owned-downloads/original/video.mp4';
    seedOfflineRecord();
    let release!: (value: danmakuApi.DanmakuEntry[]) => void;
    jest.spyOn(FS, 'readFile').mockResolvedValue('');
    const write = jest.spyOn(FS, 'writeFile').mockResolvedValue(undefined);
    jest
      .spyOn(danmakuApi, 'matchDanmaku')
      .mockImplementation((_id, _episode, onMapped) => {
        onMapped?.(76);
        return new Promise(done => {
          release = done;
        });
      });
    jest
      .spyOn(danmakuApi, 'fetchDanmaku')
      .mockResolvedValue([{ ...offlineEntry, text: 'manual' }]);
    try {
      await readyOffline();
      if (mode === 'switch')
        await Renderer.act(async () =>
          tree.root.findByType(VideoPlayer).props.onNext(),
        );
      if (mode === 'manual') {
        await Renderer.act(async () =>
          tree.root.findByType(VideoPlayer).props.onToggleDanmaku(),
        );
        await Renderer.act(async () => {
          await jest
            .mocked(showDanmakuSourceSheet)
            .mock.calls[0][0].loadEpisode(9);
        });
      }
      if (mode === 'dispose') await Renderer.act(async () => tree.unmount());
      if (mode === 'removed')
        await Renderer.act(async () => {
          useDownloadStore.setState({ tasks: [] });
        });
      await Renderer.act(async () => {
        release([offlineEntry]);
        await Promise.resolve();
        await Promise.resolve();
      });
      if (mode === 'removed') expect(write).not.toHaveBeenCalled();
      else
        expect(write).toHaveBeenCalledWith(
          '/owned-downloads/original/danmaku.json',
          encodeDanmakuCache([offlineEntry], 76),
          'utf8',
        );
      if (mode === 'manual')
        expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([
          { ...offlineEntry, text: 'manual' },
        ]);
      if (mode === 'switch')
        expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([]);
    } finally {
      mockParams.videoUrl = saved;
      mockParams.episodeHref = savedHref;
      await Renderer.act(async () => {
        useDownloadStore.setState({ tasks: [] });
      });
      storage.remove('kazumi-danmaku-subject:42:0');
    }
  },
);
test('Source offline reads the live original download directory rather than a generated playback playlist directory', async () => {
  const saved = mockParams.videoUrl,
    savedHref = mockParams.episodeHref;
  mockParams.videoUrl = 'file:///owned-downloads/original/video.mp4';
  mockParams.episodeHref = 'file:///owned-downloads/original/video.mp4';
  seedOfflineRecord();
  const automatic = jest
    .spyOn(danmakuApi, 'matchDanmaku')
    .mockResolvedValue([]);
  const read = jest
    .spyOn(FS, 'readFile')
    .mockImplementation(async path =>
      String(path) === '/owned-downloads/original/danmaku.json'
        ? encodeDanmakuCache([offlineEntry], 76)
        : '',
    );
  try {
    await readyOffline();
    expect(read).toHaveBeenCalledWith(
      '/owned-downloads/original/danmaku.json',
      'utf8',
    );
    expect(automatic).not.toHaveBeenCalled();
    expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([
      offlineEntry,
    ]);
  } finally {
    mockParams.videoUrl = saved;
    mockParams.episodeHref = savedHref;
    await Renderer.act(async () => {
      useDownloadStore.setState({ tasks: [] });
    });
    storage.remove('kazumi-danmaku-subject:42:0');
  }
});

test('a failed automatic danmaku cache write does not erase a successful online match', async () => {
  useSettingsStore.getState().set('danmakuEnabledByDefault', true);
  jest.spyOn(danmakuApi, 'matchDanmaku').mockResolvedValue([offlineEntry]);
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const originalSet = storage.set.bind(storage);
  jest.spyOn(storage, 'set').mockImplementation((key, value) => {
    if (key === 'kazumi-danmaku-subject:42:0') throw new Error('cache unavailable');
    return originalSet(key, value);
  });
  await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onLoad({
    duration: 8,
    naturalSize: { width: 320, height: 180, orientation: 'landscape' },
    audioTracks: [], videoTracks: [], textTracks: [],
  }));
  expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([offlineEntry]);
  expect(tree.root.findByType(VideoPlayer).props.danmakuEnabled).toBe(true);
});

test('a failed auxiliary offline danmaku cache read still attempts online matching', async () => {
  const saved = mockParams.videoUrl, savedHref = mockParams.episodeHref;
  mockParams.videoUrl = 'file:///owned-downloads/original/video.mp4';
  mockParams.episodeHref = 'file:///owned-downloads/original/video.mp4';
  seedOfflineRecord();
  useSettingsStore.getState().set('danmakuEnabledByDefault', true);
  const match = jest.spyOn(danmakuApi, 'matchDanmaku').mockResolvedValue([offlineEntry]);
  jest.spyOn(FS, 'readFile').mockResolvedValue('');
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    const originalGet = storage.getString.bind(storage);
    jest.spyOn(storage, 'getString').mockImplementation(key => {
      if (key === 'kazumi-danmaku-subject:42:0') throw new Error('cache unavailable');
      return originalGet(key);
    });
    await Renderer.act(async () => tree.root.findByType(VideoPlayer).props.onLoad({
      duration: 8,
      naturalSize: { width: 320, height: 180, orientation: 'landscape' },
      audioTracks: [], videoTracks: [], textTracks: [],
    }));
    expect(match).toHaveBeenCalledTimes(1);
    expect(tree.root.findByType(VideoPlayer).props.danmaku).toEqual([offlineEntry]);
    expect(tree.root.findByType(VideoPlayer).props.danmakuEnabled).toBe(true);
  } finally {
    mockParams.videoUrl = saved;
    mockParams.episodeHref = savedHref;
    useDownloadStore.setState({ tasks: [] });
  }
});

test('history persistence failure does not turn a successfully resolved episode into a playback error', async () => {
  const originalSet = storage.set.bind(storage);
  const failure = jest.spyOn(storage, 'set').mockImplementation((key, value) => {
    if (key === 'kazumi-history') throw new Error('history unavailable');
    return originalSet(key, value);
  });
  try {
    const match = jest.spyOn(danmakuApi, 'matchDanmaku').mockResolvedValue([]);
    await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
    const player = tree.root.findByType(VideoPlayer).props;
    expect(player.uri).toBe('https://fixture.test/one.mp4');
    expect(player.error).toBeFalsy();
    expect(player.resolving).toBe(false);
    await Renderer.act(async () => player.onLoad({
      duration: 8, naturalSize: { width: 320, height: 180, orientation: 'landscape' },
      audioTracks: [], videoTracks: [], textTracks: [],
    }));
    expect(match).toHaveBeenCalledTimes(1);
  } finally {
    failure.mockRestore();
  }
});

test('history persistence failure cannot block ticks or switching episodes in fullscreen', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const originalSet = storage.set.bind(storage);
  const failure = jest.spyOn(storage, 'set').mockImplementation((key, value) => {
    if (key === 'kazumi-history') throw new Error('history unavailable');
    return originalSet(key, value);
  });
  try {
    await Renderer.act(async () => {
      const player = tree.root.findByType(VideoPlayer).props;
      player.onFullscreen();
      player.onHistoryTick(3000, 8000);
      player.onNext();
    });
    const player = tree.root.findByType(VideoPlayer).props;
    expect(mockEngine.resolveVideo).toHaveBeenCalledTimes(1);
    expect(player.uri).toBe('https://fixture.test/two.mp4');
    expect(player.fullscreen).toBe(true);
    expect(player.error).toBeFalsy();
    expect(player.resolving).toBe(false);
  } finally {
    failure.mockRestore();
  }
});
