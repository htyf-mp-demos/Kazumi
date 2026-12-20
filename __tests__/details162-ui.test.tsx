jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: mockInkBegin,
    cancel: mockInkCancel,
    confirm: mockInkConfirm,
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
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import { SourceSheetPager } from '@/components/SourceSheetPager';
import { SourceIconButton } from '@/components/SourceIconButton';
import jssdk from '@htyf-mp/js-sdk';
import { FlatList, View } from 'react-native';
import { AppText } from '@/components/AppText';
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

const mockInkBegin = jest.fn();
const mockInkCancel = jest.fn();
const mockInkConfirm = jest.fn();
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
  const close = jest.fn();
  debug.beginPlayback('https://media.test/a');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={close} />,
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
  const dismiss = tree.root.findAllByType(SourceIconButton).find(n => n.props.label === '关闭')!;
  expect(dismiss.props).toMatchObject({ label: '关闭', icon: 'close' });
  await Renderer.act(async () => dismiss.props.onPress());
  expect(close).toHaveBeenCalledTimes(1);
});
test('copy is untrimmed and immediate local toast despite pending native clipboard promise', async () => {
  const debug = new SourcePlayerDebug();
  debug.beginPlayback('  https://media.test/a  ');
  const clipboard = jest
    .spyOn(jssdk, 'setClipboardString')
    .mockReturnValue(new Promise(() => {}));
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  await Renderer.act(async () => buttons('媒体地址')[0].props.onPress());
  const trailing = tree.root.findAllByType(SourceIconButton)
    .find(n => n.props.label === '复制媒体地址')!;
  expect(trailing.props.iconSize).toBe(18);
  expect(buttons('媒体地址')[0].findAllByType(SourceIconButton)).toHaveLength(0);
  await Renderer.act(async () => trailing.props.onPress());
  expect(clipboard).toHaveBeenCalledTimes(2);
  expect(clipboard).toHaveBeenLastCalledWith('  https://media.test/a  ');
  const toast = tree.root.findByType(SourceSnackBarSurface);
  expect(toast.props).toMatchObject({
    message: '已复制到剪贴板',
    containerWidth: expect.any(Number),
  });
  const previousTimeout = toast.props.onTimeout;
  await Renderer.act(async () => trailing.props.onPress());
  await Renderer.act(async () => previousTimeout());
  expect(tree.root.findByType(SourceSnackBarSurface).props.hiding).toBe(false);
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
  expect(tree.root.findByType(FlatList).props.data[1]).toBe('line 0');
  expect(tree.root.findByType(FlatList).props.data[305]).toBe('line 304');
  await Renderer.act(async () => buttons('日志')[0].props.onPress());
  await Renderer.act(async () => buttons('复制全部')[0].props.onPress());
  expect(clipboard).toHaveBeenLastCalledWith(
    debug.getSnapshot().logs.join('\n'),
  );
  const firstRaw = 'PlayerLog(prefix: p, level: warn, text:  a\nb )';
  await Renderer.act(async () => buttons('warn p  a\nb')[0].props.onPress());
  expect(clipboard).toHaveBeenLastCalledWith(firstRaw);
});
test('overview copy handlers lose ownership after switching to logs', async () => {
  const debug = new SourcePlayerDebug();
  debug.beginPlayback('https://media.test/a');
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerVideoDetailsSheet debug={debug} onClose={() => {}} />,
    );
  });
  const row = buttons('媒体地址')[0].props.onPress;
  const icon = tree.root.findAllByType(SourceIconButton)
    .find(node => node.props.label === '复制媒体地址')!.props.onPress;
  await Renderer.act(async () => buttons('日志')[0].props.onPress());
  await Renderer.act(async () => {
    row();
    icon();
  });
  expect(jssdk.setClipboardString).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(SourceSnackBarSurface)).toHaveLength(0);
  await Renderer.act(async () => buttons('概览')[0].props.onPress());
  await Renderer.act(async () => buttons('媒体地址')[0].props.onPress());
  expect(jssdk.setClipboardString).toHaveBeenCalledWith('https://media.test/a');
});
test('covered playback details retire pending copy and close actions', async () => {
  const debug = new SourcePlayerDebug(), close = jest.fn();
  debug.beginPlayback('https://media.test/a');
  type Route = NonNullable<React.ContextType<typeof SourceDialogRouteContext>>;
  const progress = { value: 1 } as Route['progress'];
  const render = (isCurrent: boolean) => (
    <SourceDialogRouteContext.Provider value={{ id: 97, progress, isCurrent, reversing: false }}>
      <PlayerVideoDetailsSheet debug={debug} onClose={close} />
    </SourceDialogRouteContext.Provider>
  );
  const header = () => tree.root.findAllByType(SourceIconButton)
    .find(node => node.props.label === '关闭')!;
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  const oldCopy = buttons('媒体地址')[0].props.onPress;
  const oldClose = header().props.onPress;
  await Renderer.act(async () => tree.update(render(false)));
  await Renderer.act(async () => { oldCopy(); oldClose(); });
  await Renderer.act(async () => tree.update(render(true)));
  await Renderer.act(async () => { oldCopy(); oldClose(); });
  expect(jssdk.setClipboardString).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  await Renderer.act(async () => buttons('媒体地址')[0].props.onPress());
  await Renderer.act(async () => header().props.onPress());
  expect(jssdk.setClipboardString).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
});
test('queued log presses do not copy after switching to the overview', async () => {
  const copy = jest.fn();
  const logs = ['one'];
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['概览', '日志']} width={400} active>
        {index => index === 0 ? <View /> : <PlayerDetailsLog logs={logs} copy={copy} />}
      </SourceSheetPager>,
    );
  });
  await Renderer.act(async () => buttons('日志')[0].props.onPress());
  const copyAll = buttons('复制全部')[0].props.onPress;
  const copyRow = buttons('one')[0].props.onPress;
  await Renderer.act(async () => buttons('概览')[0].props.onPress());
  await Renderer.act(async () => {
    copyAll();
    copyRow();
  });
  expect(copy).not.toHaveBeenCalled();
  await Renderer.act(async () => buttons('日志')[0].props.onPress());
  await Renderer.act(async () => buttons('复制全部')[0].props.onPress());
  expect(copy).toHaveBeenCalledTimes(1);
  expect(copy).toHaveBeenCalledWith('one');
});
test('log ink cancels on scroll interruption and confirms a completed release', async () => {
  const copy = jest.fn();
  mockInkBegin.mockClear();
  mockInkCancel.mockClear();
  mockInkConfirm.mockClear();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerDetailsLog logs={['one']} copy={copy} />);
  });
  const row = buttons('one')[0].props;
  const touch = { nativeEvent: { locationX: 30, locationY: 8 } };
  row.onLayout({ nativeEvent: { layout: { width: 300, height: 27 } } });
  row.onPressIn(touch);
  row.onPressOut();
  jest.advanceTimersByTime(1);
  expect(mockInkBegin).toHaveBeenCalledWith([30, 8], [300, 27], expect.any(String), 26);
  expect(mockInkCancel).toHaveBeenCalledTimes(1);
  expect(mockInkConfirm).not.toHaveBeenCalled();
  expect(copy).not.toHaveBeenCalled();

  row.onPressIn(touch);
  row.onPressOut();
  row.onPress();
  jest.advanceTimersByTime(1);
  expect(mockInkCancel).toHaveBeenCalledTimes(1);
  expect(mockInkConfirm).toHaveBeenCalledTimes(1);
  expect(copy).toHaveBeenCalledWith('one');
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
    buttons('one').find(node => node.props.onLayout)!.props.onLayout({
      nativeEvent: { layout: { width: 300, height: 27 } },
    });
    scroll().props.onContentSizeChange(300, 1300);
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
  jump.mockClear();
  await Renderer.act(async () => {
    scroll().props.onScroll({ nativeEvent: { contentOffset: { y: 910 } } });
    tree.update(<PlayerDetailsLog logs={['one', 'two']} copy={copy} />);
  });
  await Renderer.act(async () => jest.advanceTimersByTime(20));
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    scroll().props.onContentSizeChange(300, 1330);
    jest.advanceTimersByTime(20);
  });
  // The new extent is exactly 120 points from the user's offset.
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    scroll().props.onScroll({ nativeEvent: { contentOffset: { y: 941 } } });
    tree.update(<PlayerDetailsLog logs={['one', 'two', 'three']} copy={copy} />);
  });
  await Renderer.act(async () => {
    scroll().props.onContentSizeChange(300, 1360);
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenLastCalledWith({ offset: 1060, animated: false });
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
  expect(tile('编码参数')).toBeUndefined();
  await Renderer.act(async () => tile('视频参数').props.onPress());
  expect(tile('视频参数').props.expanded).toBe(true);
  expect(tile('编码参数')).toBeDefined();
  expect(tile('音频参数').props.expanded).toBe(false);
  await Renderer.act(async () => debug.resolution(1920, 1080));
  expect(tile('视频参数').props.expanded).toBe(true);
  const timing = jest.requireMock('react-native-reanimated').withTiming as jest.Mock;
  let finishCollapse: ((finished: boolean) => void) | undefined;
  timing.mockImplementationOnce((target, _config, completion) => {
    finishCollapse = completion;
    return target;
  });
  await Renderer.act(async () => tile('视频参数').props.onPress());
  expect(tile('编码参数')).toBeDefined();
  await Renderer.act(async () => tile('视频参数').props.onPress());
  await Renderer.act(async () => finishCollapse?.(true));
  expect(tile('编码参数')).toBeDefined();
  await Renderer.act(async () => tile('视频参数').props.onPress());
  expect(tile('视频参数').props.expanded).toBe(false);
  expect(tile('编码参数')).toBeUndefined();
});

test('compact media uses two measured lines while a technical row grows for all lines', async () => {
  const value = 'long technical value';
  const tile = (compact: boolean) => (
    <SourcePlayerDetailsTile label="参数" value={value} compact={compact} />
  );
  await Renderer.act(async () => { tree = Renderer.create(tile(true)); });
  const owner = () => tree.root.findAllByType(View).find(n => typeof n.props.onLayout === 'function')!;
  await Renderer.act(async () => owner().props.onLayout({ nativeEvent: { layout: { width: 354, height: 68 } } }));
  const measure = async () => {
    await Renderer.act(async () => tree.root.findAllByType(AppText)
      .find(n => n.props.children === value && n.props.onTextLayout)!.props.onTextLayout({
        nativeEvent: { lines: Array.from({ length: 4 }, (_, i) => ({
          height: 20, y: i * 20, ascender: 15,
        })) },
      }));
  };
  await measure();
  const compactHeight = owner().props.style.height;
  await Renderer.act(async () => tree.update(tile(false)));
  await measure();
  expect(owner().props.style.height - compactHeight).toBe(40);
});

test('an old log extent cannot consume the follow decision for a newly appended row', async () => {
  const copy = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<PlayerDetailsLog logs={['one']} copy={copy} />);
  });
  const list = () => tree.root.findByType(FlatList);
  const jump = jest.spyOn(list().instance, 'scrollToOffset').mockImplementation(() => {});
  const firstExtent = list().props.onContentSizeChange;
  await Renderer.act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    buttons('one').find(node => node.props.onLayout)!.props.onLayout({
      nativeEvent: { layout: { width: 300, height: 27 } },
    });
    firstExtent(300, 1300);
    jest.advanceTimersByTime(20);
  });
  jump.mockClear();
  await Renderer.act(async () => {
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 910 } } });
    tree.update(<PlayerDetailsLog logs={['one', 'two']} copy={copy} />);
  });
  await Renderer.act(async () => {
    firstExtent(300, 1300);
    buttons('two').find(node => node.props.onLayout)!.props.onLayout({
      nativeEvent: { layout: { width: 300, height: 27 } },
    });
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    list().props.onContentSizeChange(300, 1330);
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
});

test('the initial log tail jump waits until the log tab owns the scroll view', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['概览', '日志']} width={400} active>
        {index => index === 0 ? <View /> : <PlayerDetailsLog logs={['one']} copy={() => {}} />}
      </SourceSheetPager>,
    );
  });
  const list = () => tree.root.findByType(FlatList);
  const jump = jest.spyOn(list().instance, 'scrollToOffset').mockImplementation(() => {});
  await Renderer.act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    buttons('one').find(node => node.props.onLayout)!.props.onLayout({
      nativeEvent: { layout: { width: 300, height: 27 } },
    });
    list().props.onContentSizeChange(300, 1300);
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => buttons('日志')[0].props.onPress());
  await Renderer.act(async () => jest.advanceTimersByTime(20));
  expect(jump).toHaveBeenCalledWith({ offset: 1000, animated: false });
});

test('returning to the log tab keeps the reader position and follows a later near-tail append', async () => {
  const render = (active: boolean, logs: string[]) => (
    <SourceSheetPager labels={['概览', '日志']} width={400} active={active}>
      {index => index === 0 ? <View /> : <PlayerDetailsLog logs={logs} copy={() => {}} />}
    </SourceSheetPager>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(render(true, ['one']));
  });
  const list = () => tree.root.findByType(FlatList);
  const jump = jest.spyOn(list().instance, 'scrollToOffset').mockImplementation(() => {});
  const extent = async (height: number) => {
    await Renderer.act(async () => {
      list().props.onContentSizeChange(300, height);
      jest.advanceTimersByTime(20);
    });
  };
  await Renderer.act(async () => {
    buttons('日志')[0].props.onPress();
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    buttons('one').find(node => node.props.onLayout)!.props.onLayout({
      nativeEvent: { layout: { width: 300, height: 27 } },
    });
  });
  await extent(1300);
  expect(jump).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
  jump.mockClear();
  await Renderer.act(async () => {
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 900 } } });
    tree.update(render(false, ['one', 'two']));
  });
  await extent(1330);
  await Renderer.act(async () => tree.update(render(true, ['one', 'two'])));
  await Renderer.act(async () => jest.advanceTimersByTime(20));
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 1000 } } });
    tree.update(render(true, ['one', 'two', 'three']));
  });
  await extent(1360);
  expect(jump).toHaveBeenCalledTimes(1);
  expect(jump).toHaveBeenCalledWith({ offset: 1060, animated: false });
});

test('a previous log list cannot provide the extent after a clear and same-count refill', async () => {
  const render = (logs: string[]) => <PlayerDetailsLog logs={logs} copy={() => {}} />;
  await Renderer.act(async () => {
    tree = Renderer.create(render(['old']));
  });
  const list = () => tree.root.findByType(FlatList);
  const oldExtent = list().props.onContentSizeChange;
  await Renderer.act(async () => tree.update(render([])));
  await Renderer.act(async () => tree.update(render(['new'])));
  const jump = jest.spyOn(list().instance, 'scrollToOffset').mockImplementation(() => {});
  await Renderer.act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    oldExtent(300, 1300);
    jest.advanceTimersByTime(20);
  });
  expect(jump).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    list().props.onContentSizeChange(300, 700);
    jest.advanceTimersByTime(20);
  });
  expect(jump).toHaveBeenCalledWith({ offset: 400, animated: false });
});

test('page width follows the sheet inside asymmetric side insets', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
  const safe = jest.spyOn(require('react-native-safe-area-context'), 'useSafeAreaInsets')
    .mockReturnValue({ top: 62, bottom: 34, left: 14, right: 6 });
  try {
    const debug = new SourcePlayerDebug();
    await Renderer.act(async () => {
      tree = Renderer.create(<PlayerVideoDetailsSheet debug={debug} onClose={jest.fn()} />);
    });
    expect(tree!.root.findByType(SourceSheetPager).props.width).toBe(382);
  } finally {
    safe.mockRestore();
    dimensions.mockRestore();
  }
});
