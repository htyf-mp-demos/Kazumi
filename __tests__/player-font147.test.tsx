jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  runOnUI: (f: Function) => f,
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { ActivityIndicator, Text } from 'react-native';
import { VideoPlayer, type VideoPlayerProps } from '@/components/VideoPlayer';
import { DanmakuLayer } from '@/components/DanmakuLayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';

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
const layer = () => tree.root.findByType(DanmakuLayer).props;
async function setFont(value: boolean) {
  await Renderer.act(async () =>
    useSettingsStore.getState().set('useSystemFont', value),
  );
}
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

test('does not construct the danmaku item during parsing or before native initialization completes', async () => {
  await render({ uri: '', resolving: true });
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(0);
  await render({ uri, resolving: false });
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(0);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().useSystemFont).toBe(false);
});

test('reads the font at first owned initialization completion and retains it after settings change', async () => {
  await render();
  await setFont(true);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().useSystemFont).toBe(true);
  await setFont(false);
  expect(layer().useSystemFont).toBe(true);
});

test('initialization while danmaku is disabled still owns the font used on a later enable', async () => {
  await render({ danmakuEnabled: false });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await setFont(true);
  await render({ danmakuEnabled: true });
  expect(layer().useSystemFont).toBe(false);
  await render({ danmakuEnabled: false });
  await render({ danmakuEnabled: true });
  expect(layer().useSystemFont).toBe(false);
});

test('buffering, seek, fullscreen, resolving overlay and repeated native ready events retain the item font', async () => {
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await setFont(true);
  await Renderer.act(async () => {
    native().onBuffer({ isBuffering: true });
    tree.root.findByType(PlayerVideoControls).props.onSeek(2);
    native().onLoadStart();
    native().onReadyForDisplay();
    native().onLoad({ duration: 9 });
  });
  await render({ fullscreen: true, resolving: true });
  expect(layer().useSystemFont).toBe(false);
});

test('fullscreen clears visible danmaku even when the canvas size stays fixed without replacing playback', async () => {
  await setFont(true);
  await render({ fullscreen: false });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    tree.root.findByProps({ accessibilityLabel: '视频播放器' }).props.onLayout({
      nativeEvent: { layout: { width: 400, height: 240 } },
    }),
  );
  const originalVideo = tree.root.findByType(Video);
  const originalSource = native().source;
  await Renderer.act(async () => layer().canvas.addDanmaku({ text: '全屏前弹幕', type: 5 }));
  expect(tree.root.findAllByType(Text).some(node => node.props.children === '全屏前弹幕')).toBe(true);
  await render({ fullscreen: true });
  expect(tree.root.findAllByType(Text).some(node => node.props.children === '全屏前弹幕')).toBe(false);
  await Renderer.act(async () => layer().canvas.addDanmaku({ text: '退出前弹幕', type: 5 }));
  expect(tree.root.findAllByType(Text).some(node => node.props.children === '退出前弹幕')).toBe(true);
  await render({ fullscreen: false });
  expect(tree.root.findAllByType(Text).some(node => node.props.children === '退出前弹幕')).toBe(false);
  expect(tree.root.findByType(Video)).toBe(originalVideo);
  expect(native().source).toBe(originalSource);
});

test('fullscreen clears visible danmaku and later samples resume emission in the same item', async () => {
  await setFont(true);
  await render({
    fullscreen: false,
    danmaku: ['首条弹幕', '稍后弹幕'].map((text, index) => ({
      text, time: 2 + index * 0.5, type: 5 as const, color: '#ffffff', source: 'BiliBili',
    })),
  });
  await Renderer.act(async () => native().onLoad({ duration: 120 }));
  await Renderer.act(async () =>
    tree.root.findByProps({ accessibilityLabel: '视频播放器' }).props.onLayout({
      nativeEvent: { layout: { width: 400, height: 240 } },
    }),
  );
  await Renderer.act(async () => {
    native().onProgress({ currentTime: 1, playableDuration: 10 });
    native().onProgress({ currentTime: 2.1, playableDuration: 10 });
  });
  const texts = () => tree.root.findAllByType(Text).map(node => node.props.children);
  expect(texts()).toContain('首条弹幕');
  await render({ fullscreen: true });
  expect(texts()).not.toContain('首条弹幕');
  await Renderer.act(async () => native().onProgress({ currentTime: 2.6, playableDuration: 10 }));
  expect(texts()).toContain('稍后弹幕');
});

test('a repeated native load completes without reinitializing the same player item', async () => {
  const onItemInitialized = jest.fn();
  const onLoad = jest.fn();
  await render({ onItemInitialized, onLoad });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  const originalVideo = tree.root.findByType(Video);
  const originalSource = native().source;
  const loading = () =>
    tree.root.findAllByType(Text).some(node =>
      node.props.children === '视频资源解析成功, 播放器加载中',
    );
  expect(loading()).toBe(false);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('lowMemoryPolicy', 'always'),
  );
  expect(native().source).toBe(originalSource);
  await Renderer.act(async () => native().onLoadStart());
  expect(loading()).toBe(true);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(loading()).toBe(false);
  expect(tree.root.findByType(Video)).toBe(originalVideo);
  expect(onItemInitialized).toHaveBeenCalledTimes(1);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a new URI creates a new font owner after its initialization', async () => {
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await setFont(true);
  await render({ uri: 'file:///owned/next.mp4' });
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(0);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().useSystemFont).toBe(true);
});

test('a same-URI retry has a distinct native initialization and font owner', async () => {
  await render({ playbackSession: 1 });
  const firstNative = tree.root.findByType(Video);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await setFont(true);
  await render({ playbackSession: 2 });
  expect(tree.root.findByType(Video)).not.toBe(firstNative);
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(0);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().useSystemFont).toBe(true);
});

test('owned initialization error creates the item once; a later error does not refresh its font', async () => {
  await render();
  await setFont(true);
  await Renderer.act(async () =>
    native().onError({ error: { errorString: 'decoder error' } }),
  );
  expect(layer().useSystemFont).toBe(true);
  await setFont(false);
  await Renderer.act(async () =>
    native().onError({ error: { errorString: 'decoder error again' } }),
  );
  expect(layer().useSystemFont).toBe(true);
});

test.each([
  [{ localizedDescription: 'iOS media load failed' }, 'iOS media load failed'],
  [{ errorString: 'Android decoder error' }, 'Android decoder error'],
  ['native preparation failed', 'native preparation failed'],
  [{ localizedDescription: '', localizedFailureReason: 'invalid stream' }, 'invalid stream'],
  [{}, '视频加载失败'],
])('reports the native player error message for %j', async (error, expected) => {
  const onError = jest.fn();
  await render({ onError });
  await Renderer.act(async () => native().onError({ error }));
  expect(onError).toHaveBeenCalledWith(expected);
});

test.each([
  'load',
  'error',
  'progress',
  'end',
  'display',
  'buffer',
  'loadStart',
])('ignores late %s callbacks from the preceding attempt', async event => {
  const onLoad = jest.fn(),
    onError = jest.fn(),
    onProgressMs = jest.fn(),
    onEnd = jest.fn();
  await render({ playbackSession: 1, onLoad, onError, onProgressMs, onEnd });
  const old = native();
  await render({ playbackSession: 2 });
  await Renderer.act(async () => {
    if (event === 'load') old.onLoad({ duration: 30 });
    if (event === 'error')
      old.onError({
        error: { errorString: 'Failed to recognize file format' },
      });
    if (event === 'progress') old.onProgress({ currentTime: 20 });
    if (event === 'end') old.onEnd();
    if (event === 'display') old.onReadyForDisplay();
    if (event === 'buffer') old.onBuffer({ isBuffering: true });
    if (event === 'loadStart') old.onLoadStart();
  });
  expect(onLoad).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
  expect(onProgressMs).not.toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current).toBeNull();
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(0);
  expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(0);
});

test.each(['buffer', 'display', 'loadStart'])(
  'late %s cannot restart initialization or remove the initialized panel while buffering',
  async event => {
    await render({ playbackSession: 1 });
    const old = native();
    await render({ playbackSession: 2 });
    await Renderer.act(async () => native().onLoad({ duration: 9 }));
    if (event === 'display')
      await Renderer.act(async () => native().onBuffer({ isBuffering: true }));
    // Source VideoPage removes PlayerItem only for playback.loading;
    // isBuffering is a distinct state and keeps the panel/its draft.
    const expectedIndicators = 0;
    expect(tree.root.findAllByType(PlayerVideoControls)).toHaveLength(1);
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(
      expectedIndicators,
    );
    await Renderer.act(async () => {
      if (event === 'display') old.onReadyForDisplay();
      if (event === 'buffer') old.onBuffer({ isBuffering: true });
      if (event === 'loadStart') old.onLoadStart();
    });
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(
      expectedIndicators,
    );
  },
);

test('late events after disposal cannot publish error feedback or parent callbacks', async () => {
  const onLoad = jest.fn(),
    onError = jest.fn(),
    onProgressMs = jest.fn(),
    onEnd = jest.fn();
  await render({ onLoad, onError, onProgressMs, onEnd });
  const old = native();
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    old.onLoad({ duration: 9 });
    old.onProgress({ currentTime: 2 });
    old.onEnd();
    old.onError({ error: { errorString: 'Failed to recognize file format' } });
  });
  expect(
    [onLoad, onError, onProgressMs, onEnd].every(
      fn => fn.mock.calls.length === 0,
    ),
  ).toBe(true);
  expect(useSourceToast.getState().current).toBeNull();
});

test('a synchronous upstream episode switch invalidates old events before React commits the new session', async () => {
  let current = 1;
  const onLoad = jest.fn(),
    onError = jest.fn();
  await render({
    playbackSession: 1,
    isPlaybackSessionCurrent: () => current === 1,
    onEnd: () => {
      current = 2;
    },
    onLoad,
    onError,
  });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  onLoad.mockClear();
  const old = native();
  await Renderer.act(async () => {
    old.onEnd();
    old.onError({ error: { errorString: 'Failed to recognize file format' } });
    old.onLoad({ duration: 30 });
  });
  expect(onError).not.toHaveBeenCalled();
  expect(onLoad).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current).toBeNull();
  await render({
    playbackSession: 2,
    isPlaybackSessionCurrent: () => current === 2,
  });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(onLoad).toHaveBeenCalledTimes(1);
});
test('the initialized PlayerItem retains its canvas while emission is disabled and reenabled', async () => {
  await render({ danmakuEnabled: false });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(tree.root.findAllByType(DanmakuLayer)).toHaveLength(1);
  const canvas = tree.root.findByType(DanmakuLayer);
  expect(canvas.props.enabled).toBe(false);
  await render({ danmakuEnabled: true });
  expect(tree.root.findByType(DanmakuLayer)).toBe(canvas);
  expect(canvas.props.enabled).toBe(true);
});

test('buffering remains separate from explicit pause for scheduled danmaku delivery', async () => {
  await render();
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  await Renderer.act(async () => native().onBuffer({ isBuffering: true }));
  expect(layer().paused).toBe(false);
  // Delivery reads raw native state immediately; observed fields follow the timer.
  expect(layer().canvas.readPlayback().buffering).toBe(true);
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(layer().buffering).toBe(true);
});

test('153 caches all canvas options at the first owned item initialization', async () => {
  const onItemInitialized = jest.fn();
  await render({ onItemInitialized });
  await Renderer.act(async () => {
    useSettingsStore.getState().set('danmakuFontSize', 31);
    useSettingsStore.getState().set('danmakuEnabledByDefault', false);
  });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  const canvas = layer().canvas;
  expect(canvas.getSnapshot().option.fontSize).toBe(31);
  expect(onItemInitialized).toHaveBeenCalledWith(false);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('danmakuFontSize', 44),
  );
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().canvas).toBe(canvas);
  expect(canvas.getSnapshot().option.fontSize).toBe(31);
  expect(onItemInitialized).toHaveBeenCalledTimes(1);
});
test('153 replacement revokes the old canvas before the next native load', async () => {
  await render({ playbackSession: 1 });
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  const old = layer().canvas;
  await render({ playbackSession: 2 });
  expect(old.isCurrent()).toBe(false);
  expect(old.updateOption({ fontSize: 40 })).toBe(false);
  await Renderer.act(async () => native().onLoad({ duration: 9 }));
  expect(layer().canvas).not.toBe(old);
});
