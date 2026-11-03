import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import {
  PlayerVideoControls,
  PlayerIconButton,
} from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder } from 'react-native';
import { SourceResolverConsole } from '@/utils/source-player-details';
import { showPlayerVideoDetails } from '@/components/PlayerVideoDetailsSheet';
jest.mock('@/components/PlayerVideoDetailsSheet', () => ({
  showPlayerVideoDetails: jest.fn(async () => {}),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
import { removeSourceToast } from '@/services/source-toast';

const mockCapture = jest.fn(
  async (..._args: unknown[]) => 'file:///owned/frame.png',
);
jest.mock('@/services/video-frame', () => ({
  captureVideoFrame: (...args: unknown[]) => mockCapture(...args),
}));
jest.mock('react-native-video', () => ({
  __esModule: true,
  ViewType: { TEXTURE: 0 },
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({
      seek: jest.fn(),
      getCurrentPosition: async () => 30,
    }));
    return null;
  }),
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({
  CapsuleRow: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: (p: { children: React.ReactNode }) => p.children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  ReduceMotion: { Never: 'never' },
  runOnUI: (fn: Function) => fn,
}));
let tree: Renderer.ReactTestRenderer;
const uri = 'file:///owned/font.mp4';
let props: VideoPlayerProps;
async function render(p: Partial<VideoPlayerProps> = {}) {
  props = { ...props, ...p };
  await Renderer.act(async () => {
    if (tree) tree.update(<VideoPlayer {...props} />);
    else tree = Renderer.create(<VideoPlayer {...props} />);
  });
}
const native = () => tree.root.findByType(Video).props;
beforeEach(() => {
  jest.useFakeTimers();
  require('@htyf-mp/js-sdk').default.saveImageToAlbum = jest.fn(
    async () => true,
  );
  props = { uri, danmakuEnabled: true, fullscreen: true };
  jest
    .spyOn(PanResponder, 'create')
    .mockImplementation(config => ({ panHandlers: config as never }));
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  removeSourceToast();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('info opens own live controller; native telemetry is guarded and unknown MPV streams stay empty', async () => {
  const fallback = jest.fn();
  await render({ onMoreAction: fallback });
  const stale = native();
  await Renderer.act(async () =>
    native().onLoad({
      duration: 80,
      naturalSize: { width: 1920, height: 1080 },
    }),
  );
  await Renderer.act(async () =>
    tree.root.findByType(PlayerVideoControls).props.onMoreAction('info'),
  );
  expect(fallback).not.toHaveBeenCalled();
  const debug = jest.mocked(showPlayerVideoDetails).mock.calls.at(-1)![0];
  expect(debug.getSnapshot()).toMatchObject({
    url: uri,
    width: 1920,
    height: 1080,
    videoParams: '',
    playlist: '',
    audioBitrate: '',
    videoBitrate: '',
    logs: [],
  });
  await Renderer.act(async () =>
    native().onAspectRatio({ width: 1280, height: 720 }),
  );
  expect(debug.getSnapshot().width).toBe(1280);
  await Renderer.act(async () =>
    native().onError({ error: { errorString: 'raw native failure' } }),
  );
  expect(debug.getSnapshot().logs).toEqual(['raw native failure']);
  await render({ uri: 'file:///owned/new.mp4', error: null });
  await Renderer.act(async () => {
    stale.onAspectRatio({ width: 1, height: 1 });
    stale.onError({ error: { errorString: 'late' } });
  });
  expect(debug.getSnapshot()).toMatchObject({
    url: 'file:///owned/new.mp4',
    width: 1280,
    logs: ['raw native failure'],
  });
});
test('loading debug control toggles actual resolver overlay and loading success hides it', async () => {
  const consoleModel = new SourceResolverConsole(),
    append = consoleModel.begin(),
    tools = jest.fn();
  append('actual resolver log');
  await render({
    resolving: true,
    resolverConsole: consoleModel,
    onTools: tools,
  });
  expect(
    tree.root.findAll(n => n.props.testID === 'source-resolver-console'),
  ).toHaveLength(0);
  const control = () =>
    tree.root
      .findAllByType(PlayerIconButton)
      .find(n => n.props.label === '解析日志')!;
  expect(control().props.icon).toBe('bugOutlined');
  await Renderer.act(async () => control().props.onPress());
  expect(control().props.icon).toBe('bugPlain');
  expect(
    tree.root.findAll(n => n.props.testID === 'source-resolver-console').length,
  ).toBeGreaterThan(0);
  expect(tools).not.toHaveBeenCalled();
  await render({ resolving: false });
  await Renderer.act(async () =>
    native().onLoad({ duration: 80, naturalSize: { width: 1, height: 1 } }),
  );
  expect(
    tree.root.findAll(n => n.props.testID === 'source-resolver-console'),
  ).toHaveLength(0);
});
