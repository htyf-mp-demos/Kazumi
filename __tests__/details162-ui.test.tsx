jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: jest.fn(),
    cancel: jest.fn(),
    confirm: jest.fn(),
    resize: jest.fn(),
    layer: null,
  }),
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  PlayerVideoDetailsSheet,
  PlayerDetailsLog,
} from '@/components/PlayerVideoDetailsSheet';
import { SourcePlayerDetailsTile } from '@/components/SourcePlayerDetailsTile';
import { SourcePlayerDebug } from '@/services/source-player-debug';
import { SourceRouteBottomSheet } from '@/components/SourceRouteBottomSheet';
import { SourceSheetPager } from '@/components/SourceSheetPager';
import jssdk from '@htyf-mp/js-sdk';
import { FlatList } from 'react-native';
import { SourceSnackBarSurface } from '@/components/MaterialUi';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: jest.fn(() => 1),
  ReduceMotion: { Never: 'never' },
  runOnUI: (f: Function) => f,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetModal: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: (options: unknown) => options,
}));

let tree: Renderer.ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  jssdk.setClipboardString = jest.fn(async () => {});
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});
const buttons = (label: string) =>
  tree.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  );
test('real Source overview and adaptive two-tab sheet, no legacy settings or app log link', async () => {
  const debug = new SourcePlayerDebug();
  debug.setUrl('https://media.test/a');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  expect(tree.root.findByType(SourceRouteBottomSheet).props).toMatchObject({
    heightFactor: 0.86,
    compactLandscapeHeightFactor: 0.95,
  });
  expect(tree.root.findByType(SourceSheetPager).props.labels).toEqual([
    '概览',
    '日志',
  ]);
  const tiles = tree.root.findAllByType(SourcePlayerDetailsTile);
  expect(
    tiles.filter(n => n.props.label === '媒体地址')[0].props,
  ).toMatchObject({ value: 'https://media.test/a', compact: true });
  expect(tiles.filter(n => n.props.label === '播放列表')[0].props.value).toBe(
    '',
  );
  expect(buttons('复制全部')[0].props.disabled).toBe(true);
  expect(buttons('复制播放列表')).toHaveLength(0);
  expect(buttons('日志与诊断')).toHaveLength(0);
});
test('copy is untrimmed and immediate local toast despite pending native clipboard promise', async () => {
  const debug = new SourcePlayerDebug();
  debug.setUrl('  https://media.test/a  ');
  const clipboard = jest
    .spyOn(jssdk, 'setClipboardString')
    .mockReturnValue(new Promise(() => {}));
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  await Renderer.act(async () => buttons('媒体地址')[0].props.onPress());
  expect(clipboard).toHaveBeenLastCalledWith('  https://media.test/a  ');
  expect(tree.root.findByType(SourceSnackBarSurface).props.message).toBe(
    '已复制到剪贴板',
  );
});
test('logs keep original order beyond global log cap and copies preserve raw formatting/newlines', async () => {
  const debug = new SourcePlayerDebug(),
    clipboard = jest
      .spyOn(jssdk, 'setClipboardString')
      .mockResolvedValue(undefined);
  debug.appendNativeLog('PlayerLog(prefix: p, level: warn, text:  a\nb )');
  for (let i = 0; i < 305; i++) debug.appendNativeLog(`line ${i}`);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  expect(buttons('line 0')).toHaveLength(1);
  expect(tree.root.findByType(FlatList).props.data[305]).toBe('line 304');
  await Renderer.act(async () => buttons('复制全部')[0].props.onPress());
  expect(clipboard).toHaveBeenLastCalledWith(
    debug.getSnapshot().logs.join('\n'),
  );
  await Renderer.act(async () =>
    buttons(
      'PlayerLog(prefix: p, level: warn, text:  a\nb )',
    )[0].props.onPress(),
  );
  expect(clipboard).toHaveBeenLastCalledWith(
    'PlayerLog(prefix: p, level: warn, text:  a\nb )',
  );
});
test('log controller first jumps after actual layout then respects strict120 and old count while browsing', async () => {
  const copy = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerDetailsLog logs={['one']} copy={copy} />);
  });
  const scroll = () => tree.root.findByType(FlatList);
  const jump = jest
    .spyOn(scroll().instance, 'scrollToOffset')
    .mockImplementation(() => {});
  await Renderer.act(async () => {
    scroll().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    scroll().props.onContentSizeChange(300, 1300);
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
  jump.mockClear();
  await Renderer.act(async () => {
    scroll().props.onScroll({ nativeEvent: { contentOffset: { y: 880 } } });
    tree.update(<PlayerDetailsLog logs={['one', 'two']} copy={copy} />);
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    scroll().props.onScroll({ nativeEvent: { contentOffset: { y: 881 } } });
    tree.update(
      <PlayerDetailsLog logs={['one', 'two', 'three']} copy={copy} />,
    );
  });
  await Renderer.act(async () => {
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
});

test('does not mark initial follow before both native scroll metrics arrive', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerDetailsLog logs={['one']} copy={() => {}} />);
  });
  const list = () => tree.root.findByType(FlatList),
    jump = jest
      .spyOn(list().instance, 'scrollToOffset')
      .mockImplementation(() => {});
  await Renderer.act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    list().props.onContentSizeChange(300, 1300);
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
});
test('technical expansion keeps independent video/audio state while live telemetry refreshes', async () => {
  const debug = new SourcePlayerDebug();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  const tile = (label: string) =>
    tree.root
      .findAllByType(SourcePlayerDetailsTile)
      .find(n => n.props.label === label)!;
  expect(tile('视频参数').props.expanded).toBe(false);
  await Renderer.act(async () => tile('视频参数').props.onPress());
  expect(tile('视频参数').props.expanded).toBe(true);
  expect(tile('音频参数').props.expanded).toBe(false);
  await Renderer.act(async () => debug.resolution(1920, 1080));
  expect(tile('视频参数').props.expanded).toBe(true);
  await Renderer.act(async () => tile('视频参数').props.onPress());
  expect(tile('视频参数').props.expanded).toBe(false);
});
