jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnUI: (f: Function) => f,
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import { BackHandler, Text } from 'react-native';
import { AppSheet } from '@/components/AppSheet';
import { VideoPlayer, type PlayerHandle } from '@/components/VideoPlayer';
import { historyPlaybackParams } from '@/navigation/playback-route';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { parseBangumiItem } from '@/types/bangumi';
import { useSettingsStore } from '@/stores/settings-store';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { SourceDanmakuComposerField } from '@/components/SourceDanmakuComposerField';

// Raster/morph rendering is verified separately; this suite checks playback events.
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/ScreenHeader', () => {
  const React = require('react');
  const { View, Text } = require('react-native');
  return {
    getCapsuleHeaderLayout: jest.requireActual('@/components/ScreenHeader')
      .getCapsuleHeaderLayout,
    ScreenHeader: ({ title, right }: any) =>
      React.createElement(
        View,
        null,
        React.createElement(Text, null, title),
        right,
      ),
  };
});
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BottomSheetModal: React.forwardRef((props: any, ref: any) => {
      const status = React.useRef('initial');
      React.useImperativeHandle(ref, () => ({
        present: () => {
          if (status.current === 'dismissing') return;
          status.current = 'presented';
          props.onChange(0);
        },
        dismiss: () => {
          if (status.current === 'initial') {
            status.current = 'dismissing';
            return;
          }
          status.current = 'dismissed';
          props.onChange(-1);
          props.onDismiss();
        },
      }));
      return (
        <View testID="sheet" {...props}>
          {props.children}
        </View>
      );
    }),
    BottomSheetBackdrop: (props: any) => <View testID="backdrop" {...props} />,
    BottomSheetScrollView: (props: any) => (
      <View testID="sheet-scroll" {...props} />
    ),
  };
});
const mockVideoSeek = jest.fn();
jest.mock('react-native-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    ViewType: { TEXTURE: 0 },
    default: React.forwardRef((props: any, ref: any) => {
      React.useImperativeHandle(ref, () => ({
        seek: mockVideoSeek,
        enterPictureInPicture: jest.fn(),
      }));
      return <View testID="native-video" {...props} />;
    }),
  };
});
afterEach(() => jest.restoreAllMocks());
async function mount(node: React.ReactElement) {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(node);
  });
  return tree;
}
function action(tree: Renderer.ReactTestRenderer, label: string) {
  return tree.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
}

describe('tree-owned overlays and player flows', () => {
  it('restarts the control auto-hide countdown on fullscreen without replacing playback', async () => {
    jest.useFakeTimers();
    useSettingsStore.getState().reset();
    const view = (fullscreen: boolean) => (
      <VideoPlayer uri="https://cdn.test/video.mp4" fullscreen={fullscreen} />
    );
    const tree = await mount(view(false));
    try {
      const native = tree.root.findAllByProps({ testID: 'native-video' })[0];
      await Renderer.act(async () => native.props.onLoad({ duration: 120 }));
      await Renderer.act(async () => jest.advanceTimersByTime(3000));
      await Renderer.act(async () => tree.update(view(true)));
      await Renderer.act(async () => jest.advanceTimersByTime(1001));
      expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(true);
      await Renderer.act(async () => jest.advanceTimersByTime(3000));
      expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
      expect(tree.root.findAllByProps({ testID: 'native-video' })[0]).toBe(native);
    } finally {
      await Renderer.act(async () => tree.unmount());
      useSettingsStore.getState().reset();
      jest.useRealTimers();
    }
  });
  it('resumes control auto-hide after fullscreen releases a focused editor hold without replacing playback', async () => {
    jest.useFakeTimers();
    jest.spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 900, height: 500, fontScale: 1, scale: 2 });
    useSettingsStore.getState().reset();
    const view = (fullscreen: boolean) => (
      <VideoPlayer uri="https://cdn.test/video.mp4" fullscreen={fullscreen} danmakuEnabled />
    );
    const tree = await mount(view(false));
    try {
      const native = tree.root.findAllByProps({ testID: 'native-video' })[0];
      await Renderer.act(async () => native.props.onLoad({ duration: 120 }));
      const field = () => tree.root.findByType(SourceDanmakuComposerField);
      await Renderer.act(async () => {
        field().props.onChange('保留输入');
        field().props.onFocus();
      });
      await Renderer.act(async () => jest.advanceTimersByTime(5000));
      expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(true);
      await Renderer.act(async () => tree.update(view(true)));
      expect(field().props.value).toBe('保留输入');
      await Renderer.act(async () => jest.advanceTimersByTime(4001));
      expect(tree.root.findByType(PlayerVideoControls).props.visible).toBe(false);
      expect(tree.root.findAllByProps({ testID: 'native-video' })[0]).toBe(native);
    } finally {
      await Renderer.act(async () => tree.unmount());
      useSettingsStore.getState().reset();
      jest.useRealTimers();
    }
  });
  it('exits loading for a loaded resumed asset even when there is no decoded-frame event', async () => {
    const end = jest.fn();
    const tree = await mount(
      <VideoPlayer
        uri="https://cdn.test/completed.mp4"
        startPositionMs={7000}
        onEnd={end}
      />,
    );
    const native = tree.root.findAllByProps({ testID: 'native-video' })[0];
    await Renderer.act(async () =>
      native.props.onLoad({
        duration: 8,
        currentTime: 7,
        naturalSize: { width: 640, height: 360 },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      }),
    );
    expect(mockVideoSeek).toHaveBeenLastCalledWith(7);
    await Renderer.act(async () =>
      native.props.onSeek({ seekTime: 7, currentTime: 7 }),
    );
    expect(action(tree, '暂停')).toBeDefined();
    expect(tree.root.findAllByProps({ children: '视频加载中' })).toHaveLength(
      0,
    );
    await Renderer.act(async () =>
      native.props.onBuffer({ isBuffering: true }),
    );
    await Renderer.act(async () => native.props.onEnd());
    expect(action(tree, '播放')).toBeDefined();
    expect(tree.root.findAllByProps({ children: '视频加载中' })).toHaveLength(
      0,
    );
    expect(end).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => tree.unmount());
  });
  it('can open from its initial hidden state without poisoning the modal lifecycle', async () => {
    const added = jest.spyOn(BackHandler, 'addEventListener');
    const tree = await mount(
      <AppSheet visible={false} title="导入规则" onClose={jest.fn()} />,
    );
    expect(added).not.toHaveBeenCalled();
    await Renderer.act(async () =>
      tree.update(<AppSheet visible title="导入规则" onClose={jest.fn()} />),
    );
    expect(added).toHaveBeenCalledWith(
      'hardwareBackPress',
      expect.any(Function),
    );
    await Renderer.act(async () => tree.unmount());
  });
  it('opens a long coordinated scrollable at both snap points and includes the bottom safe area', async () => {
    const close = jest.fn();
    const last = jest.fn();
    const tree = await mount(
      <AppSheet visible title="来源" onClose={close}>
        {Array.from({ length: 80 }, (_, i) => (
          <Text
            key={i}
            onPress={i === 79 ? last : undefined}
          >{`条目 ${i + 1}`}</Text>
        ))}
      </AppSheet>,
    );
    const sheet = tree.root.findAllByProps({ testID: 'sheet' })[0];
    expect(sheet.props.snapPoints).toEqual(['60%', '88%']);
    expect(sheet.props.keyboardBehavior).toBe('interactive');
    expect(sheet.props.enablePanDownToClose).toBe(true);
    const scroll = tree.root.findAllByProps({ testID: 'sheet-scroll' })[0];
    expect(scroll.props.contentContainerStyle.paddingBottom).toBeGreaterThan(
      34,
    );
    const final = tree.root.findAll(
      n => n.props.children === '条目 80' && n.props.onPress,
    )[0];
    await Renderer.act(async () => final.props.onPress());
    expect(last).toHaveBeenCalled();
    await Renderer.act(async () => action(tree, '关闭面板').props.onPress());
    expect(close).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => tree.unmount());
  });
  it('dismisses through hardware back and removes the listener on unmount', async () => {
    let handler: (() => boolean) | undefined;
    const remove = jest.fn();
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, cb) => {
        handler = cb as () => boolean;
        return { remove };
      });
    const close = jest.fn();
    const tree = await mount(
      <AppSheet visible title="测试" onClose={close}>
        <Text>内容</Text>
      </AppSheet>,
    );
    await Renderer.act(async () => {
      expect(handler?.()).toBe(true);
    });
    expect(close).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => tree.unmount());
    expect(remove).toHaveBeenCalled();
  });
  it('does not close a newly selected sheet when the old one is hidden programmatically', async () => {
    const close = jest.fn();
    const tree = await mount(
      <AppSheet visible title="菜单" onClose={close}>
        <Text>内容</Text>
      </AppSheet>,
    );
    await Renderer.act(async () =>
      tree.update(<AppSheet visible={false} title="菜单" onClose={close} />),
    );
    expect(close).not.toHaveBeenCalled();
    await Renderer.act(async () => tree.unmount());
  });
  it('uses real media props for resume/headers, pauses, and invokes in-tree fullscreen', async () => {
    const progress = jest.fn(),
      fullscreen = jest.fn();
    const ref = React.createRef<PlayerHandle>();
    const tree = await mount(
      <VideoPlayer
        ref={ref}
        uri="https://cdn.test/video.mp4"
        startPositionMs={12000}
        headers={{ Referer: 'https://example.com' }}
        onProgressMs={progress}
        onFullscreen={fullscreen}
      />,
    );
    let native = tree.root.findAllByProps({ testID: 'native-video' })[0];
    const initialBufferConfig = native.props.source.bufferConfig;
    expect(native.props.source).toMatchObject({
      headers: { Referer: 'https://example.com' },
    });
    await Renderer.act(async () => {
      native.props.onLoad({
        duration: 120,
        currentTime: 0,
        naturalSize: { width: 1920, height: 1080 },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      });
      native.props.onReadyForDisplay();
    });
    expect(native.props.source.startPosition).toBeUndefined();
    expect(mockVideoSeek).toHaveBeenLastCalledWith(12);
    await Renderer.act(async () =>
      native.props.onSeek({ seekTime: 12, currentTime: 12 }),
    );
    await Renderer.act(async () => action(tree, '暂停').props.onPress());
    native = tree.root.findAllByProps({ testID: 'native-video' })[0];
    expect(native.props.paused).toBe(true);
    await Renderer.act(async () => {
      native.props.onProgress({ currentTime: 21 });
      action(tree, '全屏').props.onPress();
    });
    expect(progress).toHaveBeenCalledWith(21000, 120000);
    expect(fullscreen).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => {
      useSettingsStore.getState().set('lowMemoryPolicy', 'always');
      useSettingsStore.getState().set('defaultAspectRatioType', '4:3');
      tree.root
        .findAllByProps({ accessibilityLabel: '视频播放器' })[0]
        .props.onLayout({
          nativeEvent: { layout: { width: 800, height: 400 } },
        });
    });
    native = tree.root.findAllByProps({ testID: 'native-video' })[0];
    expect(native.props.source.bufferConfig).toBe(initialBufferConfig);
    expect(native.props.preferredForwardBufferDuration).toBe(5);
    // Source captures the default aspect at initialization, before native load.
    // A later settings edit affects the next playback session.
    expect(native.props.resizeMode).toBe('contain');
    await Renderer.act(async () =>
      tree.update(
        <VideoPlayer
          ref={ref}
          uri="https://cdn.test/video.mp4"
          playbackSession={2}
          startPositionMs={12000}
          headers={{ Referer: 'https://example.com' }}
          onProgressMs={progress}
          onFullscreen={fullscreen}
        />,
      ),
    );
    native = tree.root.findAllByProps({ testID: 'native-video' })[0];
    expect(native.props.source.bufferConfig).toMatchObject({
      maxBufferMs: 5000,
      backBufferDurationMs: 0,
    });
    expect(native.props.resizeMode).toBe('stretch');
    expect(native.props.style).toMatchObject({
      width: (400 * 4) / 3,
      height: 400,
      top: 0,
    });
    await Renderer.act(async () => tree.unmount());
    useSettingsStore.getState().reset();
  });
  it('preserves full episode roads and legacy logical episode numbers in navigation params', () => {
    const bangumi = parseBangumiItem({ id: 1 });
    const rule = { ...createEmptyPluginRule(), name: 'source' };
    const history = {
      id: 'source:1',
      bangumi,
      pluginName: 'source',
      sourceTitle: '站点上的独立片名',
      episodeIndex: 4,
      episodeName: '第5集',
      episodeHref: 'https://example.com/5',
      roadIndex: 0,
      progressMs: 120000,
      lastWatchTime: 100,
    };
    expect(historyPlaybackParams(history, [rule])).toMatchObject({
      sourceTitle: '站点上的独立片名',
      episodeIndex: 0,
      historyEpisodeIndex: 4,
      episodeHref: history.episodeHref,
    });
    const roads = [
      {
        name: '线路',
        identifier: ['1', '2', '3', '4', '5', '6'],
        data: ['1', '2', '3', '4', '5', '6'],
      },
    ];
    expect(historyPlaybackParams({ ...history, roads }, [rule])).toMatchObject({
      episodeIndex: 4,
      roads,
    });
    expect(() => historyPlaybackParams(history, [])).toThrow('恢复');
  });
});
