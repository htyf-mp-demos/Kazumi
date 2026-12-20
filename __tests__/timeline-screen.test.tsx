jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/components/SourceInkRipple', () =>
  require('../test-support/material-button-ink-native-mock.cjs'),
);
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  FlatList,
  Pressable as MockPressable,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { TimelineScreen } from '@/screens/TimelineScreen';
import { TimelineWeekPager } from '@/components/TimelineWeekPager';
import { fetchTimelineSeason } from '@/services/timeline-calendar';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import {
  CollectType,
  parseBangumiItem,
  type BangumiItem,
} from '@/types/bangumi';
import { timelineSeason, timelineSeasonLabel } from '@/utils/timeline';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/services/timeline-calendar', () => ({
  fetchTimelineSeason: jest.fn(),
}));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
// This suite checks the real switch-row callbacks; native switch motion has
// separate Source comparison evidence and cannot run in the Jest runtime.
jest.mock('@/components/MaterialSwitch', () => ({
  MaterialSwitch: () => null,
}));
// Native gesture/ticker behavior belongs to timeline-nested-scroll.test.tsx.
jest.mock('@/components/TimelineNestedScroll', () => ({
  TimelineNestedBody: (p: any) => (
    <MockView>
      {p.header}
      {p.children(() => {})}
    </MockView>
  ),
  TimelineNestedList: (p: any) =>
    p.children({
      controlled: false,
      onNativeScroll: () => {},
    }),
  TimelineNestedState: (p: any) => <MockView>{p.children}</MockView>,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/ScreenHeader', () => ({
  ScreenHeader: (p: any) => (
    <MockView>
      <MockText>{p.title}</MockText>
      {p.titleContent}
      {p.right}
    </MockView>
  ),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: (p: any) => <MockText {...p} />,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: (p: any) => <MockText {...p} />,
}));
jest.mock('@/components/TimelineCard', () => ({
  TimelineCard: (p: any) => (
    <MockPressable accessibilityLabel={String(p.item.id)} onPress={p.onPress} />
  ),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => <MockText>加载中</MockText>,
}));
jest.mock('@/components/SourceState', () => ({
  SourceState: (p: any) => (
    <MockView>
      <MockText>{p.title}</MockText>
      {p.actions}
    </MockView>
  ),
}));
jest.mock('@/components/TimelineWeekPager', () => ({
  TimelineWeekPager: (p: any) => (
    <MockView>
      {p.stateContent ??
        Array.from({ length: 7 }, (_, day) => (
          <MockView key={day}>{p.children(day)}</MockView>
        ))}
    </MockView>
  ),
}));
jest.mock('@/components/SourcePickerSheet', () => ({
  sourceSheetSize: (width: number, height: number, factor: number) => ({
    width,
    height: height * factor,
  }),
  SourceAdaptiveSheet: (p: any) =>
    p.visible ? (
      <MockView>
        <MockText>{p.title}</MockText>
        <MockPressable accessibilityLabel="关闭" onPress={p.onClose} />
        {p.children}
      </MockView>
    ) : null,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetScrollView: (p: any) => <MockView {...p} />,
}));

let tree: Renderer.ReactTestRenderer | null = null;
const load = jest.mocked(fetchTimelineSeason);
const empty = (): BangumiItem[][] => Array.from({ length: 7 }, () => []);
afterEach(async () => {
  await Renderer.act(async () => {
    tree?.unmount();
  });
  tree = null;
  load.mockReset();
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [] });
});
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(<TimelineScreen />);
  });
  return tree!;
}
async function press(t: Renderer.ReactTestRenderer, label: string) {
  const button = t.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(button).toBeDefined();
  await Renderer.act(async () => {
    button.props.onPress();
  });
}
function ids(t: Renderer.ReactTestRenderer, day: number) {
  return t.root
    .findAllByType(FlatList)
    [day].props.data.map((item: { id: number }) => item.id);
}

test('sort and persistent filters update all tab counts, and clearing filters retains sort without refetching', async () => {
  const a = parseBangumiItem({ id: 1, rating: { total: 20, score: 3 } });
  const b = parseBangumiItem({ id: 2, rating: { total: 10, score: 8 } });
  const rows = empty();
  rows[0] = [a, b];
  rows[1] = [parseBangumiItem({ id: 3 })];
  load.mockResolvedValue(rows);
  useCollectStore.setState({
    items: [{ bangumi: a, type: CollectType.watched, updatedAt: 0 }],
  });
  const t = await mount();
  expect(ids(t, 0)).toEqual([1, 2]);
  await press(t, '排序与筛选');
  await press(t, '评分优先');
  expect(ids(t, 0)).toEqual([2, 1]);
  await press(t, '隐藏看过的番剧');
  expect(t.root.findByType(TimelineWeekPager).props.counts).toEqual([
    1, 1, 0, 0, 0, 0, 0,
  ]);
  await press(t, '只看正在追的番剧');
  await press(t, '关闭');
  expect(t.root.findByType(TimelineWeekPager).props.counts).toEqual([
    0, 0, 0, 0, 0, 0, 0,
  ]);
  await press(t, '清除筛选');
  expect(ids(t, 0)).toEqual([2, 1]);
  expect(t.root.findByType(TimelineWeekPager).props.counts).toEqual([
    2, 1, 0, 0, 0, 0, 0,
  ]);
  expect(load).toHaveBeenCalledTimes(1);
  expect(
    useSettingsStore.getState().settings.timelineOnlyShowWatchingBangumis,
  ).toBe(false);
});

test('equal ratings preserve the previous sort order instead of returning to API order', async () => {
  const rows = empty();
  rows[0] = [
    parseBangumiItem({ id: 1, rating: { total: 100, score: 5.6 } }),
    parseBangumiItem({ id: 2, rating: { total: 50, score: 5.6 } }),
    parseBangumiItem({ id: 3, rating: { total: 200, score: 5.6 } }),
  ];
  load.mockResolvedValue(rows);
  const t = await mount();
  expect(ids(t, 0)).toEqual([3, 1, 2]);
  await press(t, '排序与筛选');
  await press(t, '评分优先');
  expect(ids(t, 0)).toEqual([3, 1, 2]);
  await press(t, '默认顺序');
  await press(t, '评分优先');
  expect(ids(t, 0)).toEqual([1, 2, 3]);
  expect(load).toHaveBeenCalledTimes(1);
});

test('network failure retries, then a real season choice updates the heading and treats empty history as failure', async () => {
  const rows = empty();
  rows[0] = [parseBangumiItem({ id: 4 })];
  load
    .mockRejectedValueOnce(Error('private transport detail'))
    .mockResolvedValueOnce(rows)
    .mockResolvedValueOnce(empty());
  const t = await mount();
  expect(
    t.root
      .findAllByType(MockText)
      .some(node => node.props.children === '暂时无法加载番剧'),
  ).toBe(true);
  const retry = t.root.findAll(
    n =>
      n.props.accessibilityLabel === '重试' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => {
    retry.props.onPress();
    retry.props.onPress();
  });
  expect(load).toHaveBeenCalledTimes(2);
  expect(ids(t, 0)).toEqual([4]);
  const now = new Date(),
    current = timelineSeason(now);
  await press(t, `切换放送季度，${timelineSeasonLabel(current)}`);
  const year = now.getFullYear() - 1;
  const heading = t.root.findAll(n => n.props.children === String(year))[0];
  let section: Renderer.ReactTestInstance | null = heading;
  const winter = (n: Renderer.ReactTestInstance) =>
    n.props.accessibilityLabel === '冬季' &&
    typeof n.props.onPress === 'function';
  while (section && !section.findAll(winter).length) section = section.parent;
  expect(section).not.toBeNull();
  await Renderer.act(async () => {
    section!.findAll(winter)[0].props.onPress();
  });
  expect(load.mock.calls[2][0]).toBe(year * 4);
  expect(
    t.root
      .findAllByType(MockText)
      .some(node => node.props.children === `${year}年冬季`),
  ).toBe(true);
  expect(
    t.root
      .findAllByType(MockText)
      .some(node => node.props.children === '暂时无法加载番剧'),
  ).toBe(true);
});

test('partial history is visible while loading; user sorts affect later appends and the final load uses the latest sort', async () => {
  const { TimelineSeasonProgress } = jest.requireActual<
    typeof import('@/services/timeline-calendar')
  >('@/services/timeline-calendar');
  const progress = new TimelineSeasonProgress();
  let publish!: NonNullable<Parameters<typeof fetchTimelineSeason>[2]>;
  let finish!: (rows: BangumiItem[][]) => void;
  load.mockImplementation((_season, _now, onProgress) => {
    publish = onProgress!;
    return new Promise(resolve => {
      finish = resolve;
    });
  });
  const t = await mount();
  expect(t.root.findAllByType(FlatList)).toHaveLength(0);
  const rows = (values: number[]) =>
    values.map(id =>
      parseBangumiItem({
        id,
        date: '2026-07-01',
        rating: { total: 100 - id, score: 5.6 },
      }),
    );
  await Renderer.act(async () => {
    progress.append(rows([2, 1]));
    publish(progress);
  });
  expect(ids(t, 2)).toEqual([2, 1]);
  expect(t.root.findByType(TimelineWeekPager).props.loading).toBe(true);
  expect(
    t.root.findAll(
      n =>
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith('切换放送季度') &&
        typeof n.props.onPress === 'function',
    )[0].props.disabled,
  ).toBe(true);
  await press(t, '排序与筛选');
  await press(t, '默认顺序');
  expect(ids(t, 2)).toEqual([1, 2]);
  await Renderer.act(async () => {
    progress.append(rows([4, 3]));
    publish(progress);
  });
  expect(ids(t, 2)).toEqual([1, 2, 4, 3]);
  await press(t, '评分优先');
  await Renderer.act(async () => {
    finish(progress.snapshot());
  });
  expect(ids(t, 2)).toEqual([1, 2, 4, 3]);
  expect(t.root.findByType(TimelineWeekPager).props.loading).toBe(false);
  expect(load).toHaveBeenCalledTimes(1);
});

test('filtering every partial row retains the Source loading state; obsolete progress after unmount is ignored', async () => {
  const { TimelineSeasonProgress } = jest.requireActual<
    typeof import('@/services/timeline-calendar')
  >('@/services/timeline-calendar');
  const progress = new TimelineSeasonProgress();
  let publish!: NonNullable<Parameters<typeof fetchTimelineSeason>[2]>;
  let finish!: (rows: BangumiItem[][]) => void;
  load.mockImplementation((_season, _now, onProgress) => {
    publish = onProgress!;
    return new Promise(resolve => {
      finish = resolve;
    });
  });
  useSettingsStore.getState().set('timelineOnlyShowWatchingBangumis', true);
  const t = await mount();
  await Renderer.act(async () => {
    progress.append([parseBangumiItem({ id: 1, date: '2026-07-01' })]);
    publish(progress);
  });
  expect(t.root.findAllByType(FlatList)).toHaveLength(0);
  await Renderer.act(async () => {
    tree!.unmount();
    tree = null;
  });
  const snapshot = jest.spyOn(progress, 'snapshot');
  await Renderer.act(async () => {
    publish(progress);
    finish(empty());
  });
  expect(snapshot).not.toHaveBeenCalled();
});
