import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import { HistoryPlaybackRecord } from '@/components/HistoryPlaybackRecord';
import { HistoryRecordTile } from '@/components/HistoryRecordTile';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { SourcePickerScreen } from '@/screens/SourcePickerScreen';
import { SourcePickerSheet } from '@/components/SourcePickerSheet';
import { SourceSearchGroupView } from '@/components/SourceSearchGroupView';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { showSourceMessage } from '@/services/source-toast';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { parseBangumiItem, type WatchHistoryItem } from '@/types/bangumi';
import { usePluginStore } from '@/stores/plugin-store';
const mockNavigation = {
  push: jest.fn(),
  goBack: jest.fn(),
  isFocused: jest.fn(() => true),
  dispatch: jest.fn(),
  setParams: jest.fn(),
  getState: jest.fn(() => ({ key: 'root', routes: [] as { key: string }[], index: 0 })),
  addListener: () => () => {},
};
const mockBangumi = parseBangumiItem({ id: 42, nameCn: '条目' });
const mockEngine = { search: jest.fn(), fetchRoads: jest.fn() };
const mockGetEngine = () => mockEngine;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useIsFocused: () => true,
  useRoute: () => ({ key: 'picker', params: { bangumi: mockBangumi } }),
  StackActions: { pop: (count: number) => ({ type: 'POP', payload: { count } }) },
}));
jest.mock('@/collector', () => ({
  useCollector: () => ({ getRuleEngine: mockGetEngine }),
}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, left: 0, right: 0, bottom: 34 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: (text: string) => ({
    width: text.length * 16 + 0.4,
    height: 16 * 1.43,
  }),
}));
jest.mock('@/components/HistoryRecordTile', () => ({
  HistoryRecordTile: (props: any) => <MockView {...props} />,
}));
jest.mock('@/components/SourcePickerSheet', () => ({
  SourcePickerSheet: ({ children }: any) => <MockView>{children}</MockView>,
}));
jest.mock('@/components/SourceSearchGroupView', () => ({
  SourceSearchGroupView: (props: any) => <MockView {...props} />,
}));
jest.mock('@/components/SourceGroupMenu', () => ({ SourceMenu: () => null }));
jest.mock('@/components/SourceAliasDialogs', () => ({
  SourceAliasDialog: () => null,
  SourceKeywordDialog: () => null,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetModalProvider: ({ children }: any) => children,
  BottomSheetScrollView: require('react-native').ScrollView,
}));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
const rule = parsePluginRule({
  name: 'source',
  baseURL: 'https://source.test',
});
const entry = (id = 'first'): WatchHistoryItem => ({
  id,
  bangumi: mockBangumi,
  pluginName: rule.name,
  sourceUrl: `https://source.test/${id}`,
  episodeHref: 'old',
  episodeIndex: 0,
  episodeName: '1',
  roadIndex: 0,
  progressMs: 0,
  lastWatchTime: 1,
});
const source = { name: 'result', src: 'https://source.test/result' };
const roads = [
  { name: 'road', data: ['https://source.test/ep1'], identifier: ['1'] },
];
const deferred = <T,>() => {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { resolve, reject, promise };
};
let view: Renderer.ReactTestRenderer | undefined;
function Record({ id }: { id: string }) {
  return (
    <HistoryPlaybackRecord
      entry={entry(id)}
      rules={[rule]}
      engine={mockEngine}
      width={360}
      first
      last
      editing={false}
      busy={false}
      collectBusy={false}
      collectType={0}
      onDetails={jest.fn()}
      onCollect={jest.fn()}
      onDelete={async () => {}}
    />
  );
}
function Scene({
  ids = ['first'],
  picker = false,
}: {
  ids?: string[];
  picker?: boolean;
}) {
  return (
    <>
      {picker ? (
        <SourcePickerScreen />
      ) : (
        ids.map(id => <Record key={id} id={id} />)
      )}
      <SourceDialogRouteHost />
    </>
  );
}
const tiles = () => view!.root.findAllByType(HistoryRecordTile);
const groups = () => view!.root.findAllByType(SourceSearchGroupView);
beforeEach(() => {
  jest.clearAllMocks();
  mockEngine.search.mockResolvedValue({ data: [source] });
  usePluginStore.setState({ installedRules: [rule] });
});
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(e.id);
  usePluginStore.setState({ installedRules: [] });
});
it('cancels history lookup through the root dialog Back path and suppresses a late successful result', async () => {
  const request = deferred<typeof roads>();
  mockEngine.fetchRoads.mockReturnValue(request.promise);
  await Renderer.act(async () => {
    view = Renderer.create(<Scene />);
  });
  await Renderer.act(async () => tiles()[0].props.onPlay());
  expect(sourceDialogRoutes.current).toBeDefined();
  expect(
    view!.root.findAllByProps({ children: '获取中' }).length,
  ).toBeGreaterThan(0);
  const signal = mockEngine.fetchRoads.mock.calls[0][2] as AbortSignal;
  expect(signal.aborted).toBe(false);
  await Renderer.act(async () => {
    expect(sourceDialogRoutes.back()).toBe(true);
  });
  expect(signal.aborted).toBe(true);
  await Renderer.act(async () => request.resolve(roads));
  expect(mockNavigation.push).not.toHaveBeenCalled();
  expect(showSourceMessage).not.toHaveBeenCalled();
});
it('owns history requests per mounted card and removes a covered card loading route without cancelling another card', async () => {
  const first = deferred<typeof roads>(),
    second = deferred<typeof roads>();
  mockEngine.fetchRoads
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  await Renderer.act(async () => {
    view = Renderer.create(<Scene ids={['first', 'second']} />);
  });
  await Renderer.act(async () => {
    tiles()[0].props.onPlay();
    tiles()[1].props.onPlay();
  });
  expect(mockEngine.fetchRoads).toHaveBeenCalledTimes(2);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(2);
  const [a, b] = mockEngine.fetchRoads.mock.calls.map(
    call => call[2] as AbortSignal,
  );
  await Renderer.act(async () => view!.update(<Scene ids={['second']} />));
  expect(a.aborted).toBe(true);
  expect(b.aborted).toBe(false);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(1);
  await Renderer.act(async () => {
    first.resolve(roads);
    second.resolve(roads);
  });
  expect(mockNavigation.push).toHaveBeenCalledTimes(1);
  expect(mockNavigation.push).toHaveBeenCalledWith(
    'Player',
    expect.objectContaining({ episodeHref: roads[0].data[0] }),
  );
});
it('converts failed online history road lookup to the Source unavailable message after dismissing loading', async () => {
  mockEngine.fetchRoads.mockRejectedValue(Error('network'));
  await Renderer.act(async () => {
    view = Renderer.create(<Scene />);
  });
  await Renderer.act(async () => tiles()[0].props.onPlay());
  expect(showSourceMessage).toHaveBeenCalledWith(
    '在线源不可用，请重新选择播放源',
  );
  expect(sourceDialogRoutes.current).toBeUndefined();
  expect(mockNavigation.push).not.toHaveBeenCalled();
});
it('a covered source picker removes only its own route when its native sheet finishes closing', async () => {
  await Renderer.act(async () => { view = Renderer.create(<Scene picker />); });
  mockNavigation.isFocused.mockReturnValueOnce(false);
  mockNavigation.getState.mockReturnValueOnce({
    key: 'root', index: 2, routes: [{ key: 'details' }, { key: 'picker' }, { key: 'player' }],
  });
  await Renderer.act(async () => view!.root.findByType(SourcePickerSheet).props.onClose());
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(mockNavigation.dispatch).toHaveBeenCalledWith({
    type: 'POP', payload: { count: 1 }, source: 'picker', target: 'root',
  });
});

it('source-picker request owns a root loading dialog, Back aborts it, and a late rejection is consumed', async () => {
  const request = deferred<typeof roads>();
  mockEngine.fetchRoads.mockReturnValue(request.promise);
  await Renderer.act(async () => {
    view = Renderer.create(<Scene picker />);
  });
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  expect(
    view!.root.findAllByProps({ children: '正在获取播放列表' }).length,
  ).toBeGreaterThan(0);
  const signal = mockEngine.fetchRoads.mock.calls[0][2] as AbortSignal;
  await Renderer.act(async () => {
    sourceDialogRoutes.back();
  });
  expect(signal.aborted).toBe(true);
  await Renderer.act(async () => request.reject(Error('late rejection')));
  expect(mockNavigation.push).not.toHaveBeenCalled();
  expect(showSourceMessage).not.toHaveBeenCalled();
});
it('source-picker dismisses loading before pushing a ready playlist and cancels pending work on owner disposal', async () => {
  const first = deferred<typeof roads>();
  mockEngine.fetchRoads.mockReturnValue(first.promise);
  await Renderer.act(async () => {
    view = Renderer.create(<Scene picker />);
  });
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  await Renderer.act(async () => first.resolve(roads));
  expect(sourceDialogRoutes.current).toBeUndefined();
  expect(mockNavigation.push).toHaveBeenCalledWith(
    'Player',
    expect.objectContaining({
      roads,
      sourceUrl: source.src,
      openedFromSourcePicker: true,
    }),
  );
  mockNavigation.push.mockClear();
  const second = deferred<typeof roads>();
  mockEngine.fetchRoads.mockReturnValue(second.promise);
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  const signal = mockEngine.fetchRoads.mock.calls.at(-1)![2] as AbortSignal;
  await Renderer.act(async () => view!.update(<Scene ids={[]} />));
  expect(signal.aborted).toBe(true);
  await Renderer.act(async () => second.resolve(roads));
  expect(mockNavigation.push).not.toHaveBeenCalled();
});

it('ignores queued playback and retry actions while the source picker is covered', async () => {
  mockEngine.fetchRoads.mockResolvedValue(roads);
  await Renderer.act(async () => { view = Renderer.create(<Scene picker />); });
  mockNavigation.isFocused.mockReturnValueOnce(false);
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  expect(mockEngine.fetchRoads).not.toHaveBeenCalled();
  expect(sourceDialogRoutes.current).toBeUndefined();
  mockEngine.search.mockClear();
  mockNavigation.isFocused.mockReturnValueOnce(false);
  await Renderer.act(async () => groups()[0].props.onRetry());
  expect(mockEngine.search).not.toHaveBeenCalled();
  await Renderer.act(async () => groups()[0].props.onRetry());
  expect(mockEngine.search).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  expect(mockEngine.fetchRoads).toHaveBeenCalledTimes(1);
  expect(mockNavigation.push).toHaveBeenCalledWith('Player', expect.anything());
});

it('ignores an old result selection after a source query replaces its results', async () => {
  mockEngine.fetchRoads.mockResolvedValue(roads);
  const replacement = { ...source, src: '/replacement' };
  await Renderer.act(async () => { view = Renderer.create(<Scene picker />); });
  const previous = groups()[0].props.onPlay;
  mockEngine.search.mockResolvedValueOnce({ data: [replacement] });
  await Renderer.act(async () => groups()[0].props.onRetry());
  await Renderer.act(async () => previous(source));
  expect(mockEngine.fetchRoads).not.toHaveBeenCalled();
  await Renderer.act(async () => groups()[0].props.onPlay(replacement));
  expect(mockEngine.fetchRoads).toHaveBeenCalledWith(rule, replacement.src, expect.anything());
});

it('does not open the player when a pending playlist belongs to replaced results', async () => {
  const playlist = deferred<typeof roads>();
  mockEngine.fetchRoads.mockReturnValueOnce(playlist.promise).mockResolvedValue(roads);
  const replacement = { ...source, src: '/replacement' };
  await Renderer.act(async () => { view = Renderer.create(<Scene picker />); });
  await Renderer.act(async () => groups()[0].props.onPlay(source));
  expect(mockEngine.fetchRoads).toHaveBeenCalledTimes(1);
  mockEngine.search.mockResolvedValueOnce({ data: [replacement] });
  await Renderer.act(async () => groups()[0].props.onRetry());
  await Renderer.act(async () => playlist.resolve(roads));
  expect(mockNavigation.push).not.toHaveBeenCalled();
  expect(sourceDialogRoutes.current).toBeUndefined();
  await Renderer.act(async () => groups()[0].props.onPlay(replacement));
  expect(mockNavigation.push).toHaveBeenCalledWith(
    'Player', expect.objectContaining({ sourceUrl: replacement.src }),
  );
});

it('ignores a queued footer collapse while the source picker is covered', async () => {
  await Renderer.act(async () => { view = Renderer.create(<Scene picker />); });
  await Renderer.act(async () => groups()[0].props.onDisplay('expanded'));
  const collapse = groups()[0].props.onCollapseFooter;
  mockNavigation.isFocused.mockReturnValueOnce(false);
  await Renderer.act(async () => collapse());
  expect(groups()[0].props.display).toBe('expanded');
  await Renderer.act(async () => groups()[0].props.onCollapseFooter());
  expect(groups()[0].props.display).toBe('collapsed');
});

it('keeps rule names as literal keys and ignores a removed source for automatic expansion', async () => {
  const removed = { ...rule, name: 'constructor' };
  const remaining = { ...rule, name: '__proto__' };
  const first = deferred<{ data: typeof source[] }>();
  const second = deferred<{ data: typeof source[] }>();
  usePluginStore.setState({ installedRules: [removed, remaining] });
  mockEngine.search.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await Renderer.act(async () => {
    view = Renderer.create(<Scene picker />);
  });
  expect(groups().map(group => group.props.display)).toEqual(['collapsed', 'collapsed']);
  await Renderer.act(async () => {
    usePluginStore.setState({ installedRules: [remaining] });
  });
  await Renderer.act(async () => first.resolve({ data: [source] }));
  await Renderer.act(async () => second.resolve({ data: [source] }));
  expect(groups()).toHaveLength(1);
  expect(groups()[0].props.group.pluginName).toBe('__proto__');
  expect(groups()[0].props.display).toBe('preview');
});
