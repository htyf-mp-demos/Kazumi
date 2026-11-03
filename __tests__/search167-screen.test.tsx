import React from 'react';
import Renderer from 'react-test-renderer';
import {
  FlatList,
  TextInput,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { SearchScreen } from '@/screens/SearchScreen';
import { SearchResultCard } from '@/components/SearchWidgets';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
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

const capturedOfficial = require('../test-support/source-search167/official-search.json');
const capturedMirror = require('../test-support/source-search167/mirror-401.json');
const oldFetch = globalThis.fetch;
let tree: Renderer.ReactTestRenderer | null = null;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  globalThis.fetch = oldFetch;
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [] });
  mockNav.navigate.mockClear();
});
test('homepage Return uses real API/session pipeline and displays search cards with default mirror preference', async () => {
  const request = jest.fn(
    async (url: RequestInfo | URL) =>
      ({
        ok: !String(url).startsWith('https://api.kazumi.fyi/'),
        status: String(url).startsWith('https://api.kazumi.fyi/') ? 401 : 200,
        json: async () =>
          String(url).startsWith('https://api.kazumi.fyi/')
            ? capturedMirror
            : capturedOfficial,
      }) as Response,
  );
  globalThis.fetch = request;
  expect(useSettingsStore.getState().settings.bangumiAcceleration).toBe(
    'mirror',
  );
  await Renderer.act(async () => {
    tree = Renderer.create(<SearchScreen />);
  });
  await Renderer.act(async () =>
    tree!.root.findByProps({ testID: 'search-body' }).props.onLayout({
      nativeEvent: { layout: { width: 402, height: 600 } },
    }),
  );
  await Renderer.act(async () =>
    tree!.root.findByType(TextInput).props.onChangeText('海贼王'),
  );
  expect(request).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    tree!.root.findByType(TextInput).props.onSubmitEditing(),
  );
  const list = tree!.root.findByType(FlatList);
  expect(list.props.data).toHaveLength(20);
  expect(list.props.numColumns).toBe(2);
  expect(tree!.root.findAllByType(SearchResultCard)).toHaveLength(20);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toBe(
    'https://api.bgm.tv/v0/search/subjects?limit=20&offset=0',
  );
  expect(useSettingsStore.getState().settings.searchHistory).toEqual([
    '海贼王',
  ]);
  expect(useSettingsStore.getState().settings.bangumiAcceleration).toBe(
    'mirror',
  );
  await Renderer.act(async () =>
    tree!.root.findAllByType(SearchResultCard)[0].props.onPress(),
  );
  expect(mockNav.navigate).toHaveBeenCalledWith('Info', {
    bangumi: list.props.data[0],
  });
});

test('ID search displays a public subject even when the signed-in account API is unavailable', async () => {
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'fixture-token');
  const request = jest.fn(async (url: RequestInfo | URL) => {
    const publicSubject = String(url).includes('/p1/subjects/42');
    return {
      ok: publicSubject,
      status: publicSubject ? 200 : 401,
      json: async () => publicSubject ? { id: 42, name: 'fixture', name_cn: '番剧' } : {},
    } as Response;
  });
  globalThis.fetch = request;
  await Renderer.act(async () => { tree = Renderer.create(<SearchScreen />); });
  await Renderer.act(async () => tree!.root.findByType(TextInput).props.onChangeText('id:42'));
  await Renderer.act(async () => tree!.root.findByType(TextInput).props.onSubmitEditing());
  expect(tree!.root.findByType(FlatList).props.data).toEqual([
    expect.objectContaining({ id: 42, nameCn: '番剧' }),
  ]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(String(request.mock.calls[0][0])).toContain('/p1/subjects/42');
});

test('homepage search still displays results when search history cannot be saved', async () => {
  const previousSet = useSettingsStore.getState().set;
  useSettingsStore.setState({ set: () => { throw Error('storage unavailable'); } });
  const request = jest.fn(async () => ({
    ok: true, status: 200, json: async () => capturedOfficial,
  }) as Response);
  globalThis.fetch = request;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SearchScreen />); });
    await Renderer.act(async () => tree!.root.findByType(TextInput).props.onChangeText('海贼王'));
    await Renderer.act(async () => tree!.root.findByType(TextInput).props.onSubmitEditing());
    expect(tree!.root.findByType(FlatList).props.data).toHaveLength(20);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    useSettingsStore.setState({ set: previousSet });
  }
});
