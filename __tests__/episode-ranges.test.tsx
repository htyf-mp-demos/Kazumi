import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { View as MockView } from 'react-native';
import { EpisodeTile } from '@/components/EpisodeTile';
import Renderer from 'react-test-renderer';
import { episodeRanges } from '@/utils/episode-ranges';
import { PlayerEpisodes } from '@/components/PlayerEpisodes';
import { EpisodeRangeStrip } from '@/components/EpisodeRangeStrip';

jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/SourceRouteBottomSheet', () => ({
  SourceRouteBottomSheet: require('react-native').View,
}));
jest.mock('@/components/SourceIconButton', () => ({
  SourceIconButton: (props: any) => (
    <MockView {...props} accessibilityLabel={props.label} />
  ),
}));
const mockLongPress = jest.fn(() => true);
const mockAllowPress = jest.fn(() => true);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/SourceTooltip', () => ({
  useSourceTooltip: jest.fn(() => ({
    longPress: mockLongPress,
    allowPress: mockAllowPress,
  })),
}));
jest.mock('@/components/SourcePlaylistLoading', () => ({
  SourcePlaylistLoading: () => null,
}));
jest.mock('@/components/useEpisodeSelectorInk', () => ({
  useEpisodeSelectorInk: () => ({
    handlers: {
      onPressIn: jest.fn(),
      onPressOut: jest.fn(),
      onTouchCancel: jest.fn(),
    },
    confirm: jest.fn(),
  }),
}));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
jest.mock('@/components/SourceState', () => ({ SourceState: () => null }));
jest.mock('@/stores/settings-store', () => ({ useSettingsStore: () => false }));
jest.mock('@/hooks/useSourceSplitRow', () => ({
  useSourceSplitRow: () => ({}),
  useSourceSplitRowColor: () => ({}),
}));

it.each([
  [0, 0, 0],
  [50, 0, 0],
  [51, 2, 50],
  [300, 6, 250],
  [301, 4, 300],
  [501, 6, 500],
])(
  'covers %i episodes without skipped or repeated indices',
  (count, length, start) => {
    const ranges = episodeRanges(count);
    expect(ranges.length).toBe(length);
    expect(ranges.bounds(999)).toEqual({ start, end: count });
    for (let i = 0; i < count; i++) {
      const bounds = ranges.bounds(ranges.indexOf(i));
      expect(i >= bounds.start && i < bounds.end).toBe(true);
    }
  },
);

it('opens the active range, marks playback elsewhere and locates it again', async () => {
  const onSelect = jest.fn();
  const roads = [
    {
      name: '主线路',
      data: Array.from({ length: 301 }, (_, i) => String(i)),
      identifier: [],
    },
  ];
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerEpisodes
        title="测试"
        roads={roads}
        selectedRoad={0}
        selectedEpisode={300}
        playing
        offline={false}
        onSelect={onSelect}
        onDownload={jest.fn()}
      />,
    );
  });
  const scrollTo = (y: number) =>
    tree.root
      .findAllByProps({ testID: 'episode-panel-scroll' })
      .find(node => node.props.onScroll)!
      .props.onScroll({ nativeEvent: { contentOffset: { y } } });
  await Renderer.act(async () => scrollTo(100));
  expect(
    tree.root.findAllByProps({ testID: 'episode-toolbar-divider' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => scrollTo(0));
  expect(
    tree.root.findAllByProps({ testID: 'episode-toolbar-divider' }),
  ).toHaveLength(0);
  const strip = () => tree.root.findByType(EpisodeRangeStrip);
  const press = (accessibilityLabel: string) =>
    tree.root
      .findAllByProps({ accessibilityLabel })
      .find(n => n.props.onPress)!
      .props.onPress();
  expect(strip().props.selected).toBe(3);
  await Renderer.act(async () =>
    strip()
      .findAllByProps({ testID: 'episode-range-1' })
      .find(n => n.props.onPress)!
      .props.onPress(),
  );
  expect(
    strip().findByProps({ testID: 'episode-range-playing' }),
  ).toBeDefined();
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '第301集' }),
  ).toHaveLength(0);
  await Renderer.act(async () => press('第101集'));
  expect(onSelect).toHaveBeenCalledWith(100, 0);
  await Renderer.act(async () => press('定位当前集'));
  expect(strip().props.selected).toBe(3);
  await Renderer.act(async () => press('第301集'));
  expect(onSelect).toHaveBeenLastCalledWith(300, 0);
  await Renderer.act(async () => press('切换为列表视图'));
  expect(tree.root.findAllByProps({ children: '301' }).length).toBeGreaterThan(
    0,
  );
  await Renderer.act(async () => press('第301集'));
  expect(onSelect).toHaveBeenLastCalledWith(300, 0);
  await Renderer.act(async () => press('切换为网格视图'));
  expect(strip().props.selected).toBe(3);
  await Renderer.act(async () => tree.unmount());
});

it('measures the source upper quartile in Unicode code points and limits sampling to 60', () => {
  const {
    typicalEpisodeUnits,
    episodeGrid,
  } = require('@/utils/episode-ranges');
  expect(typicalEpisodeUnits(4, ['1', '2', '3', '第十三集特别篇'])).toBeCloseTo(
    11.2,
  );
  expect(
    typicalEpisodeUnits(100, [
      ...Array(60).fill('😀'),
      ...Array(40).fill('长标题'),
    ]),
  ).toBe(1.6);
  expect(episodeGrid(340, 1, 6)).toEqual({ width: 108, height: 52 });
  expect(episodeGrid(340, 2, 10)).toEqual({ width: 166, height: 86 });
});

it('browses another road without switching playback and returns to the active range', async () => {
  const onSelect = jest.fn();
  const roads = [
    {
      name: ' 主线路 ',
      data: Array.from({ length: 51 }, (_, i) => String(i)),
      identifier: [],
    },
    { name: '  ', data: ['other'], identifier: ['特别篇'] },
  ];
  let tree!: Renderer.ReactTestRenderer;
  let sheet!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <PlayerEpisodes
        title="测试"
        roads={roads}
        selectedRoad={0}
        selectedEpisode={50}
        playing
        offline={false}
        onSelect={onSelect}
        onDownload={jest.fn()}
      />,
    );
  });
  const press = (
    root: Renderer.ReactTestInstance,
    accessibilityLabel: string,
  ) =>
    root
      .findAllByProps({ accessibilityLabel })
      .find(n => n.props.onPress)!
      .props.onPress();
  const open = () => press(tree.root, '切换播放线路，当前 主线路，共 2 条线路');
  await Renderer.act(async () => {
    open();
    open();
  });
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
  const entry = sourceDialogRoutes.getSnapshot()[0];
  expect(entry.animationStyle).toMatchObject({
    forwardMs: 250,
    reverseMs: 200,
  });
  await Renderer.act(async () => {
    sheet = Renderer.create(<>{entry.content}</>);
  });
  expect(sheet.root.findByProps({ heightFactor: 0.72 }).props.expanded).toBe(
    false,
  );
  expect(
    sheet.root.findByProps({ accessibilityLabel: '主线路，51 集' }).props
      .accessibilityState.selected,
  ).toBe(true);
  await Renderer.act(async () => {
    sheet.root.findByProps({ label: '关闭' }).props.onPress();
  });
  expect(onSelect).not.toHaveBeenCalled();
  expect(tree.root.findByType(EpisodeRangeStrip).props.selected).toBe(1);
  await Renderer.act(async () => {
    const exit = sourceDialogRoutes.getSnapshot()[0];
    sourceDialogRoutes.complete(exit.id, exit.revision);
    sheet.unmount();
  });
  await Renderer.act(async () => open());
  await Renderer.act(async () => {
    sheet = Renderer.create(<>{sourceDialogRoutes.getSnapshot()[0].content}</>);
  });
  await Renderer.act(async () => press(sheet.root, '线路 2，1 集'));
  expect(onSelect).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(EpisodeRangeStrip)).toHaveLength(0);
  await Renderer.act(async () => press(tree.root, '特别篇'));
  expect(onSelect).toHaveBeenCalledWith(0, 1);
  await Renderer.act(async () => press(tree.root, '定位当前集'));
  expect(tree.root.findByType(EpisodeRangeStrip).props.selected).toBe(1);
  await Renderer.act(async () => {
    sheet.unmount();
    tree.unmount();
    const exit = sourceDialogRoutes.getSnapshot()[0];
    if (exit) sourceDialogRoutes.complete(exit.id, exit.revision);
  });
});

it('keeps the cache percentage and episode identity in both modes and hides status offline', async () => {
  const props = {
    name: '序章',
    ordinal: 3,
    index: 0,
    last: true,
    selected: true,
    offline: false,
    onPress: jest.fn(),
    onLayout: jest.fn(),
    download: {
      state: 'downloading',
      progress: 0.426,
    } as import('@/services/download-manager').DownloadTask,
  };
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<EpisodeTile {...props} />);
  });
  for (const children of ['03', '缓存 43%', '43%'])
    expect(tree.root.findAllByProps({ children }).length).toBeGreaterThan(0);
  await Renderer.act(async () =>
    tree.update(<EpisodeTile {...props} grid={{ width: 98, height: 52 }} />),
  );
  const button = () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '序章，缓存 43%' })
      .find(n => n.props.onPressIn)!;
  expect(
    require('@/components/SourceTooltip').useSourceTooltip,
  ).toHaveBeenLastCalledWith('序章 · 缓存 43%', expect.anything(), true);
  await Renderer.act(async () =>
    button().props.onPressIn({ nativeEvent: { locationX: 3, locationY: 4 } }),
  );
  expect(
    require('react-native-reanimated').withTiming,
  ).toHaveBeenLastCalledWith(8, { duration: 200 });
  await Renderer.act(async () => button().props.onLongPress());
  expect(mockLongPress).toHaveBeenCalled();
  expect(
    require('react-native-reanimated').withTiming,
  ).toHaveBeenLastCalledWith(26, { duration: 200 });
  mockAllowPress.mockReturnValueOnce(false);
  await Renderer.act(async () => button().props.onPress());
  expect(props.onPress).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree.update(<EpisodeTile {...props} offline />),
  );
  expect(tree.root.findAllByProps({ children: '43%' })).toHaveLength(0);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '序章' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => tree.unmount());
});
