jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnUI: (f: Function) => f,
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';

const mockSeek = jest.fn();
jest.mock('react-native-video', () => {
  const ReactModule = require('react');
  return {
    __esModule: true,
    ViewType: { TEXTURE: 0 },
    default: ReactModule.forwardRef((_props: unknown, ref: unknown) => {
      ReactModule.useImperativeHandle(ref, () => ({ seek: mockSeek }));
      return null;
    }),
  };
});
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/DanmakuLayer', () => ({ DanmakuLayer: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({ CapsuleRow: () => null }));

afterEach(() => {
  useSettingsStore.getState().reset();
  jest.useRealTimers();
  mockSeek.mockClear();
  removeSourceToast();
});

it('each native error event publishes fresh Source feedback and preserves raw duration/action', async () => {
  useSettingsStore.getState().set('showPlayerError', true);
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoPlayer uri="file:///owned/error.mp4" />);
  });
  const native = () => tree.root.findByType(Video).props;
  const event = { error: { errorString: 'owned decoder diagnostic' } };
  await Renderer.act(async () => native().onError(event));
  const first = useSourceToast.getState().current!;
  expect(first).toMatchObject({
    message: '播放器内部错误 owned decoder diagnostic file:///owned/error.mp4',
    duration: 5000,
    actionLabel: 'Dismiss',
  });
  await Renderer.act(async () => native().onError(event));
  expect(useSourceToast.getState().current?.revision).toBe(first.revision + 1);
  const second = useSourceToast.getState().current;
  await Renderer.act(async () => {
    useSettingsStore.getState().set('showPlayerError', false);
  });
  await Renderer.act(async () => native().onError(event));
  expect(useSourceToast.getState().current).toBe(second);
  await Renderer.act(async () => {
    native().onError({
      error: { errorString: 'Failed to recognize file format' },
    });
  });
  expect(useSourceToast.getState().current).toMatchObject({
    message: '加载失败, 请尝试更换其他视频来源',
    duration: 2000,
    actionLabel: 'Dismiss',
  });
  await Renderer.act(async () => tree.unmount());
});

it('restarts completed playback from the HUD, double tap and imperative resume without rewinding an ordinary pause', async () => {
  jest.useFakeTimers();
  const ended = jest.fn(),
    ref = React.createRef<PlayerHandle>();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <VideoPlayer ref={ref} uri="file:///owned/playback.mp4" onEnd={ended} />,
    );
  });
  const native = () => tree.root.findByType(Video).props;
  const hud = () => tree.root.findByType(PlayerVideoControls).props;
  await Renderer.act(async () => {
    native().onLoad({ duration: 8 });
    native().onProgress({ currentTime: 8 });
    native().onEnd();
  });
  expect(hud().paused).toBe(true);
  await Renderer.act(async () => hud().onPlayPause());
  expect(mockSeek).toHaveBeenLastCalledWith(0);
  expect(hud()).toMatchObject({ time: 0, paused: false });
  expect(ended).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );

  mockSeek.mockClear();
  await Renderer.act(async () => native().onProgress({ currentTime: 3 }));
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  await Renderer.act(async () => hud().onPlayPause());
  await Renderer.act(async () => hud().onPlayPause());
  expect(mockSeek).not.toHaveBeenCalled();
  expect(hud()).toMatchObject({ time: 3, paused: false });

  await Renderer.act(async () => native().onEnd());
  const surface = () =>
    tree.root.findByProps({
      testID: 'player-tap-surface',
    }).props;
  const tap = () => {
    tree.root.findByProps({ testID: 'player-gesture-surface' }).props
      .onTouchStart({ nativeEvent: { pageX: 200, pageY: 100 } });
    surface().onPressOut();
    surface().onPress();
  };
  await Renderer.act(async () => {
    tap();
    jest.advanceTimersByTime(100);
    tap();
  });
  expect(mockSeek).toHaveBeenLastCalledWith(0);
  expect(hud().paused).toBe(false);
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );

  await Renderer.act(async () => native().onEnd());
  await Renderer.act(async () => ref.current?.resume());
  expect(mockSeek).toHaveBeenCalledTimes(2);
  expect(hud()).toMatchObject({ time: 0, paused: false });
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 0, currentTime: 0 }),
  );

  // A user seeking back after EOF chooses that point, rather than a replay.
  await Renderer.act(async () => native().onEnd());
  await Renderer.act(async () => ref.current?.seek(2));
  await Renderer.act(async () =>
    native().onSeek({ seekTime: 2, currentTime: 2 }),
  );
  mockSeek.mockClear();
  await Renderer.act(async () => ref.current?.resume());
  expect(mockSeek).not.toHaveBeenCalled();
  expect(hud()).toMatchObject({ time: 2, paused: false });
  await Renderer.act(async () => tree.unmount());
});
