import { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import React from 'react';
import Video from 'react-native-video';
import Renderer from 'react-test-renderer';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { PanResponder } from 'react-native';
jest.mock('@/components/PlayerVideoDetailsSheet', () => ({
  showPlayerVideoDetails: jest.fn(async () => {}),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
import { removeSourceToast } from '@/services/source-toast';

const mockResume = jest.fn(async () => {});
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
      resume: mockResume,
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
beforeEach(() => {
  jest.useFakeTimers();
  mockResume.mockReset();
  mockResume.mockResolvedValue(undefined);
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

const controls = () => tree.root.findByType(PlayerVideoControls).props;
test('actual composer ports read the current session/name live and send only through owned connection', async () => {
  const send = jest.fn(async () => {}),
    c = new SourceSyncplayUiController(async () => ({
      disconnect: async () => {},
      sendChatMessage: send,
    }));
  await render({ syncplay: c });
  await Renderer.act(async () =>
    tree.root.findByType(Video).props.onLoad({ duration: 120 }),
  );
  const ports = controls().composerPlayback;
  expect(ports.hasSession()).toBe(false);
  await expect(ports.sendChat('before')).rejects.toThrow('unavailable');
  await c.createRoom('00123456', 'Name');
  expect(ports.hasSession()).toBe(true);
  expect(ports.room()).toBe('00123456');
  expect(ports.username()).toBe('Name');
  await ports.sendChat('hello');
  expect(send).toHaveBeenCalledWith('hello');
  await c.exitRoom();
  expect(ports.hasSession()).toBe(false);
  expect(ports.room()).toBe('');
  await expect(ports.sendChat('after')).rejects.toThrow('unavailable');
  expect(send).toHaveBeenCalledTimes(1);
});
