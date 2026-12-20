import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast } from '@/services/source-toast';

jest.mock('react-native-video', () => ({
  __esModule: true,
  ViewType: { TEXTURE: 0 },
  default: require('react').forwardRef(() => null),
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({ CapsuleRow: () => null }));

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: (p: { children: React.ReactNode }) => p.children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  Easing: { linear: (value: number) => value, bezier: () => (value: number) => value },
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
  props = { uri, danmakuEnabled: true };
  useSettingsStore.getState().reset();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  useSettingsStore.getState().reset();
  removeSourceToast();
  jest.useRealTimers();
});

test('aspect defaults are captured when initialization begins, before native load', async () => {
  await render();
  await Renderer.act(async () =>
    useSettingsStore.getState().set('defaultAspectRatioType', 'cover'),
  );
  expect(native().resizeMode).toBe('contain');
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(native().resizeMode).toBe('contain');
});
test('current aspect commands do not persist defaults and replacement restores its initialization default', async () => {
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  const controls = tree.root.findByType(PlayerVideoControls).props;
  expect(typeof controls.onAspectChange).toBe('function');
  await Renderer.act(async () => controls.onAspectChange(2));
  expect(native().resizeMode).toBe('cover');
  expect(useSettingsStore.getState().settings.defaultAspectRatioType).toBe(
    'contain',
  );
  await render({ playbackSession: 2 });
  expect(native().resizeMode).toBe('contain');
  await Renderer.act(async () => controls.onAspectChange(3));
  expect(native().resizeMode).toBe('contain');
});
test('a fresh media initialization requests the stored default speed before native load', async () => {
  const onRateChange = jest.fn();
  await render({ rate: 2, onRateChange, playbackSession: 1 });
  expect(onRateChange).toHaveBeenLastCalledWith(1);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('defaultPlaySpeed', 1.75),
  );
  await render({ playbackSession: 2 });
  expect(onRateChange).toHaveBeenLastCalledWith(1.75);
});

test('more settings requests the real dedicated sheet for the current owned canvas', async () => {
  const { sourceDialogRoutes } = require('@/services/source-dialog-routes');
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await Renderer.act(async () =>
    tree.root.findByType(PlayerVideoControls).props.onMoreAction('settings'),
  );
  const entries = sourceDialogRoutes.getSnapshot();
  expect(entries).toHaveLength(1);
  expect(entries[0].content.props.canvas.getSnapshot().option.fontSize).toBe(
    useSettingsStore.getState().settings.danmakuFontSize,
  );
  const {
    PlayerDanmakuSettingsSheet,
  } = require('@/components/PlayerDanmakuSettingsSheet');
  expect(entries[0].content.type).toBe(PlayerDanmakuSettingsSheet);
  for (const entry of entries) sourceDialogRoutes.nativeDismissed(entry.id);
});
