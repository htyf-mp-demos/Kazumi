import React from 'react';
import Renderer from 'react-test-renderer';
import {
  FlatList,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { SearchScreen } from '@/screens/SearchScreen';
import { SearchFilterSheet } from '@/components/SearchFilterSheet';
import { MaterialMenu } from '@/components/MaterialMenu';
import { SearchResultCard } from '@/components/SearchWidgets';
import {
  fetchSourceSearchPage,
  fetchPublicBangumiSubject,
} from '@/services/bangumi-api';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { CollectType, parseBangumiItem } from '@/types/bangumi';
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);

const mockNav = { navigate: jest.fn(), goBack: jest.fn() };
const mockRoute: { params?: Record<string, unknown> } = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => mockRoute,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/services/bangumi-api', () => ({
  fetchSourceSearchPage: jest.fn(),
  fetchPublicBangumiSubject: jest.fn(),
}));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextHeight: () => undefined,
}));
jest.mock('@/components/ScreenHeader', () => ({
  ScreenHeader: (p: any) => <MockText>{p.title}</MockText>,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => <MockText {...p}>loading</MockText>,
}));
jest.mock('@/components/NetworkImage', () => ({
  NetworkImage: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SourceStateAction', () => ({
  SourceStateAction: (p: any) => (
    <MockText accessibilityLabel={p.label} onPress={p.onPress}>
      {p.label}
    </MockText>
  ),
}));
jest.mock('@/components/SearchFilterSheet', () => ({
  SearchFilterSheet: (p: any) => <MockView testID="draft" {...p} />,
}));
jest.mock('@/components/MaterialMenu', () => ({
  MaterialMenu: (p: any) => <MockView {...p} />,
}));

let tree: Renderer.ReactTestRenderer | null = null;
const page = jest.mocked(fetchSourceSearchPage),
  subject = jest.mocked(fetchPublicBangumiSubject);
const row = (id: number) =>
  parseBangumiItem({
    id,
    name_cn: `番剧${id}`,
    date: '2026-10-01',
    rating: { score: 8 },
  });
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  page.mockReset();
  subject.mockReset();
  mockNav.navigate.mockClear();
  mockRoute.params = undefined;
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [] });
});
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(<SearchScreen />);
  });
  await Renderer.act(async () => {
    tree!.root
      .findByProps({ testID: 'search-body' })
      .props.onLayout({ nativeEvent: { layout: { width: 402, height: 600 } } });
  });
  return tree!;
}
async function press(label: string) {
  const control = tree!.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
  expect(control).toBeDefined();
  await Renderer.act(async () => control.props.onPress());
}
async function type(value: string) {
  await Renderer.act(async () =>
    tree!.root.findByType(TextInput).props.onChangeText(value),
  );
}

test('canonical search field submits on Return, uses two-column Source results and preserves draft-only typing', async () => {
  page.mockResolvedValue({ items: [row(1), row(2)], rawCount: 2 });
  const t = await mount(),
    input = t.root.findByType(TextInput);
  await type(' 名称  tag:治愈 tag:治愈 sort:rank ');
  expect(page).not.toHaveBeenCalled();
  await Renderer.act(async () => input.props.onSubmitEditing());
  expect(t.root.findByType(TextInput).props.value).toBe(
    '名称 tag:治愈 sort:rank',
  );
  expect(page).toHaveBeenCalledWith(
    expect.objectContaining({ keyword: '名称', tags: ['治愈'], sort: 'rank' }),
    0,
  );
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([
    '名称 tag:治愈 sort:rank',
  ]);
  expect(t.root.findByType(FlatList).props.numColumns).toBe(2);
  expect(t.root.findByType(FlatList).props.data.map((r: any) => r.id)).toEqual([
    1, 2,
  ]);
  expect(t.root.findByType(TextInput)).toBe(input);
  await Renderer.act(async () =>
    t.root
      .findByProps({ testID: 'search-body' })
      .props.onLayout({ nativeEvent: { layout: { width: 402, height: 300 } } }),
  );
  expect(t.root.findByType(TextInput)).toBe(input);
  expect(t.root.findByType(FlatList).props.style.marginTop).toBe(0);
  await type('尚未提交');
  expect(page).toHaveBeenCalledTimes(1);
  expect(t.root.findByType(FlatList).props.data.map((r: any) => r.id)).toEqual([
    1, 2,
  ]);
  await press('筛选番剧');
  expect(t.root.findByType(SearchFilterSheet).props.initial.state.keyword).toBe(
    '尚未提交',
  );
  await Renderer.act(async () =>
    t.root.findByType(SearchFilterSheet).props.onClose(),
  );
  expect(page).toHaveBeenCalledTimes(1);
  await press('清空搜索');
  expect(t.root.findByType(TextInput).props.value).toBe('');
  expect(t.root.findByType(FlatList).props.data).toEqual([]);
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([
    '名称 tag:治愈 sort:rank',
  ]);
});

test('committed collection filters hide results, show-all retains search, sort resubmits and ID zero hides sort', async () => {
  page.mockResolvedValue({ items: [row(1)], rawCount: 1 });
  subject.mockResolvedValue(row(0));
  useCollectStore.setState({
    items: [{ bangumi: row(1), type: CollectType.watched, updatedAt: 0 }],
  });
  const t = await mount();
  await type('名称');
  await press('搜索');
  await press('筛选番剧');
  await Renderer.act(async () => {
    const p = t.root.findByType(SearchFilterSheet).props;
    p.onApply({ ...p.initial, hideWatched: true });
  });
  expect(t.root.findByType(FlatList).props.data).toEqual([]);
  expect(
    t.root
      .findAllByType(MockText)
      .some(n => n.props.children === '这些番剧被筛选隐藏了'),
  ).toBe(true);
  const calls = page.mock.calls.length;
  await press('显示全部');
  expect(page).toHaveBeenCalledTimes(calls);
  expect(t.root.findByType(FlatList).props.data.map((r: any) => r.id)).toEqual([
    1,
  ]);
  await Renderer.act(async () =>
    t.root
      .findByType(MaterialMenu)
      .props.items.find((item: any) => item.label === '按评分排序')
      .onPress(),
  );
  expect(page).toHaveBeenLastCalledWith(
    expect.objectContaining({ sort: 'score' }),
    0,
  );
  expect(t.root.findByType(TextInput).props.value).toBe('名称 sort:score');
  await type('id:000');
  await press('搜索');
  expect(subject).toHaveBeenCalledWith('0');
  expect(
    t.root.findAll(n => n.props.accessibilityLabel === '排序方式'),
  ).toHaveLength(0);
  expect(t.root.findByType(FlatList).props.data[0].id).toBe(0);
});

test('history management deletes individual rows/clears without confirmation; private mode writes nothing', async () => {
  useSettingsStore
    .getState()
    .set('searchHistory', ['名称 tag:治愈', 'id:0012']);
  const t = await mount();
  await press('管理');
  const remove = t.root.findAll(
    n =>
      n.props.accessibilityLabel === '删除这条搜索记录' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => remove.props.onPress());
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([
    'id:0012',
  ]);
  await press('清空');
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([]);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('privateMode', true),
  );
  page.mockResolvedValue({ items: [], rawCount: 0 });
  await type('私密');
  await press('搜索');
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([]);
  await Renderer.act(async () =>
    useSettingsStore.getState().set('themeMode', 'dark'),
  );
  expect(t.root.findByType(TextInput).props.keyboardAppearance).toBe('dark');
});

test('load-more follows the submitted query and raw count, rather than an edited draft; cards open the subject', async () => {
  page
    .mockResolvedValueOnce({ items: [row(1)], rawCount: 20 })
    .mockResolvedValueOnce({ items: [row(2)], rawCount: 1 });
  const t = await mount();
  await type('原查询');
  await press('搜索');
  await type('新草稿');
  await press('加载更多');
  expect(page).toHaveBeenLastCalledWith(
    expect.objectContaining({ keyword: '原查询' }),
    20,
  );
  expect(t.root.findByType(FlatList).props.data.map((r: any) => r.id)).toEqual([
    1, 2,
  ]);
  await Renderer.act(async () =>
    t.root.findAllByType(SearchResultCard)[0].props.onPress(),
  );
  expect(mockNav.navigate).toHaveBeenCalledWith('Info', { bangumi: row(1) });
});

test('image entry returns to this search and an identical returned query still submits again', async () => {
  mockRoute.params = { keyword: '同名', imageSearchResultId: 1 };
  page.mockResolvedValue({ items: [], rawCount: 0 });
  const t = await mount();
  expect(page).toHaveBeenCalledTimes(1);
  await press('以图搜番');
  expect(mockNav.navigate).toHaveBeenCalledWith('ImageSearch', {
    returnToSearch: true,
  });
  await type('草稿');
  mockRoute.params = { keyword: '同名', imageSearchResultId: 2 };
  await Renderer.act(async () => t.update(<SearchScreen />));
  expect(page).toHaveBeenCalledTimes(2);
  expect(t.root.findByType(TextInput).props.value).toBe('同名');
});
