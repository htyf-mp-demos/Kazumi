import React from 'react';
import Renderer from 'react-test-renderer';
import { PanResponder } from 'react-native';
import WebView from 'react-native-webview';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { VideoSnifferHost, type VideoSnifferHostRef } from '@/collector/webview/VideoSnifferHost';
import { createRuleEngine, type RuleEngine } from '@/collector/engine/rule-engine';
import { RuleEngine as CollectorRuleEngine } from '@/collector/engine/rule-engine';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { parseBangumiItem } from '@/types/bangumi';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { removeSourceToast } from '@/services/source-toast';
import * as danmaku from '@/services/danmaku';
const { runInNewContext } = require('node:vm');

// Run the shipped RN Video JS wrapper; replace only the actual native view.
jest.mock('react-native-video', () => jest.requireActual('react-native-video/src'));
jest.mock('react-native-video/src/specs/VideoNativeComponent', () => ({
  __esModule: true, default: 'RNCVideoIntegrationFixture',
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null, PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/CapsuleRow', () => ({ CapsuleRow: () => null }));
jest.mock('@/components/PlayerEpisodes', () => ({ PlayerContentTabs: () => null, PlayerEpisodes: () => null }));
jest.mock('@/components/DanmakuSourceSheet', () => ({ showDanmakuSourceSheet: jest.fn(async () => undefined) }));
jest.mock('@/components/SourceEpisodeComments', () => ({ SourceEpisodeComments: () => null }));
jest.mock('@/components/AppSheet', () => ({ AppSheet: () => null }));
jest.mock('@/components/DownloadEpisodeSheet', () => ({ DownloadEpisodeSheet: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({ FlutterLoadingIndicator: () => null }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: require('react-native').Text }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: require('react-native').Text }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: (p: any) => p.children }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ addListener: () => () => {}, goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: mockParams }), useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaFrameContext: require('react').createContext(null),
  SafeAreaInsetsContext: require('react').createContext({ top: 62, bottom: 34, left: 0, right: 0 }),
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: (p: { children: React.ReactNode }) => p.children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1, ReduceMotion: { Never: 'never' }, runOnUI: (fn: Function) => fn,
}));
jest.mock('@/collector', () => ({ useCollector: () => ({ getRuleEngine: mockGetRuleEngine }) }));
let mockEngine: RuleEngine;
const mockGetRuleEngine = () => mockEngine;
const mockRule = parsePluginRule({ name: 'fixture', baseURL: 'https://page.test', userAgent: 'RuleAgent', referer: 'https://page.test/' });
const mockParams = {
  bangumi: parseBangumiItem({ id: 42, name: '测试' }), rule: mockRule,
  pluginName: 'fixture', roadIndex: 0, episodeIndex: 0,
  episodeHref: '/episode', videoUrl: '',
  roads: [{ name: '线路', data: ['/episode'], identifier: ['第1集'] }],
};
const originalParams = { ...mockParams };
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  jest.spyOn(PanResponder, 'create').mockImplementation(config => ({ panHandlers: config as never }));
  jest.spyOn(danmaku, 'matchDanmaku').mockResolvedValue([]);
  useSettingsStore.getState().reset();
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {} });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  Object.assign(mockParams, originalParams);
  useSettingsStore.getState().reset();
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {} });
  removeSourceToast();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('script media headers reach the native player through the ordinary playback screen', async () => {
  mockParams.rule = {
    ...mockRule,
    scriptSource: { format: 'drpy3', code: 'fixture' },
  };
  mockParams.episodeHref = 'opaque-episode';
  const roads = [{ name:'线路', playFlag:'script-flag', data:['opaque-episode'], identifier:['第1集'] }];
  mockParams.roads = roads;
  const source = {
    search: jest.fn(async () => ({})),
    detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({
      parse: 0,
      url: 'https://media.test/episode.m3u8',
      header: {
        'User-Agent': 'ScriptPlayer/1.0',
        Referer: 'https://media.test/watch',
        'X-Playback-Token': 'fixture-token',
      },
    })),
  };
  mockEngine = new CollectorRuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver('fixture', source));
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerScreen />);
  });
  const native = tree!.root.findByType('RNCVideoIntegrationFixture' as any);
  expect(native.props.src.requestHeaders).toEqual(expect.arrayContaining([
    { key:'User-Agent', value:'ScriptPlayer/1.0' },
    { key:'Referer', value:'https://media.test/watch' },
    { key:'X-Playback-Token', value:'fixture-token' },
  ]));
  expect(native.props.src.requestHeaders.filter((item: {key:string}) => item.key.toLowerCase() === 'user-agent')).toHaveLength(1);
  expect(native.props.src.requestHeaders.filter((item: {key:string}) => item.key.toLowerCase() === 'referer')).toHaveLength(1);
  expect(source.play).toHaveBeenCalledWith('script-flag', 'opaque-episode', ['script-flag'], expect.any(AbortSignal));
});

test('script page resolution does not reintroduce credentials filtered across origins', async () => {
  mockParams.rule = { ...mockRule, scriptSource: { format:'drpy3', code:'fixture' } };
  mockParams.episodeHref = 'opaque-episode';
  const roads = [{ name:'线路', playFlag:'script-flag', data:['opaque-episode'], identifier:['第1集'] }];
  mockParams.roads = roads;
  const source = {
    search: jest.fn(async () => ({})),
    detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({
      parse:1,
      url:'https://page.test/watch',
      header:{ Cookie:'private=1', Authorization:'Bearer fixture', Referer:'https://page.test/' },
    })),
  };
  const sniffer = {
    resolve: jest.fn(async () => ({ url:'https://cdn.test/video.m3u8', headers:{}, offset:0, type:'online' as const })),
    cancel: jest.fn(),
  };
  mockEngine = new CollectorRuleEngine(undefined, undefined, undefined, sniffer,
    async () => new DrpySourceDriver('fixture', source));
  await Renderer.act(async () => { tree = Renderer.create(<PlayerScreen />); });
  const native = tree!.root.findByType('RNCVideoIntegrationFixture' as any);
  expect(native.props.src.requestHeaders).toEqual(expect.arrayContaining([
    { key:'user-agent', value:'RuleAgent' },
    { key:'Referer', value:'https://page.test/' },
  ]));
  expect(native.props.src.requestHeaders.map((item: {key:string}) => item.key.toLowerCase()))
    .not.toEqual(expect.arrayContaining(['cookie', 'authorization']));
});

test('the JS HLS response reaches the player and fullscreen retains that same native source', async () => {
  const ref = React.createRef<VideoSnifferHostRef>();
  mockEngine = createRuleEngine({
    resolve: (...args) => ref.current!.resolve(...args),
    cancel: () => ref.current?.cancel(),
  });
  const resolve = jest.spyOn(mockEngine, 'resolveVideo');
  await Renderer.act(async () => {
    tree = Renderer.create(<><VideoSnifferHost ref={ref} /><PlayerScreen /></>);
  });
  expect(resolve).toHaveBeenCalledTimes(1);
  const view = tree!.root.findByType(WebView);
  expect(view.props.source.uri).toBe('https://page.test/episode');
  const onMessage = view.props.onMessage;
  class Response {
    url = 'https://cdn.test/manifest'; status = 200;
    headers = { get: () => 'application/vnd.apple.mpegurl' };
    async text() { return '#EXTM3U'; }
    clone() { return this; }
  }
  const original = new Response();
  const pageFetch = jest.fn(async () => original);
  const context: any = {
    URL, Response, fetch: pageFetch,
    XMLHttpRequest: class { setRequestHeader() {} open() {} },
    document: { baseURI: 'https://page.test/', documentElement: {}, querySelectorAll: () => [] },
    MutationObserver: class { observe() {} },
    location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'BrowserAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => onMessage({ nativeEvent: { data: raw } }) },
  };
  context.window = context;
  runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, context);
  await Renderer.act(async () => { expect(await context.fetch('https://cdn.test/manifest')).toBe(original); });
  const native = () => tree!.root.findByType('RNCVideoIntegrationFixture' as any);
  const video = native(), source = video.props.src;
  expect(source.uri).toBe('https://cdn.test/manifest');
  expect(source.type).toBe('m3u8');
  expect(source.requestHeaders).toEqual(expect.arrayContaining([
    { key: 'user-agent', value: 'RuleAgent' }, { key: 'referer', value: 'https://page.test/' },
  ]));
  await Renderer.act(async () => video.props.onVideoLoad({ nativeEvent: { duration: 120 } }));
  await Renderer.act(async () => video.props.onVideoProgress({ nativeEvent: {
    currentTime: 42, playableDuration: 90, seekableDuration: 120,
  } }));
  await Renderer.act(async () => tree!.root.findByType(PlayerVideoControls).props.onFullscreen());
  await Renderer.act(async () => {
    jest.mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    tree!.update(<><VideoSnifferHost ref={ref} /><PlayerScreen /></>);
  });
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(pageFetch).toHaveBeenCalledTimes(1);
  expect(native()).toBe(video);
  expect(native().props.src).toBe(source);
});
