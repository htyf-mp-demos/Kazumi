import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, StyleSheet, Dimensions } from 'react-native';
import { useSourceEpisodeComments } from '@/hooks/useSourceEpisodeComments';
import { SourceEpisodeCommentsPicker } from '@/components/SourceEpisodeCommentsPicker';
import { SourceEpisodeComments } from '@/components/SourceEpisodeComments';
import { UserCommentCard } from '@/components/UserCommentCard';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  sourceCommentEpisode,
  sourceCommentEpisodes,
  sourceEpisodeDiscussion,
} from '@/services/source-episode-comments';
import { showSourceMessage } from '@/services/source-toast';
jest.mock('@/services/source-episode-comments', () => ({
  sourceCommentEpisode: jest.fn(),
  sourceCommentEpisodes: jest.fn(),
  sourceEpisodeDiscussion: jest.fn(),
  sourceCommentEpisodeType: (type: number) =>
    ['EP', 'SP', 'OP', 'ED'][type] ?? '',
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
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/UserCommentCard', () => ({
  UserCommentCard: (p: any) => <MockView {...p} />,
}));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: (text: string) => ({
    width: text.length * 16 + 0.4,
    height: 16 * 1.43,
  }),
}));
jest.mock('@/services/source-rule-field-text', () => ({
  measureRuleFieldText: (
    _s: string,
    _w: number,
    size: number,
    height: number,
  ) => ({ height: size * height, baseline: size }),
}));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
const getEpisode = jest.mocked(sourceCommentEpisode),
  getEpisodes = jest.mocked(sourceCommentEpisodes),
  getComments = jest.mocked(sourceEpisodeDiscussion);
const info = (id: number) => ({
  id,
  episode: id / 10,
  type: 0,
  name: `original${id}`,
  nameCn: `标题${id}`,
});
const rows = () => [
  { createdAt: 10, content: 'early', replies: [] },
  { createdAt: 20, content: 'late', replies: [] },
];
const deferred = <T,>() => {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { resolve, reject, promise };
};
let tree: Renderer.ReactTestRenderer | undefined,
  state: ReturnType<typeof useSourceEpisodeComments>;
function Scene({
  episode = 1,
  selection = '0:0',
  enabled = true,
  panel = false,
}: {
  episode?: number;
  selection?: string;
  enabled?: boolean;
  panel?: boolean;
}) {
  state = useSourceEpisodeComments({
    subject: 42,
    episode,
    selection,
    enabled,
  });
  return (
    <>
      {panel ? (
        <SourceEpisodeComments state={state} onImage={jest.fn()} />
      ) : null}
      <SourceDialogRouteHost />
    </>
  );
}
const render = async (props: Parameters<typeof Scene>[0] = {}) => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Scene {...props} />);
  });
};
const update = async (props: Parameters<typeof Scene>[0]) => {
  await Renderer.act(async () => {
    tree!.update(<Scene {...props} />);
  });
};
beforeEach(() => {
  Dimensions.set({
    window: { width: 402, height: 926, scale: 2, fontScale: 1 },
  });
  jest.clearAllMocks();
  getEpisode.mockImplementation(async (_subject, episode) =>
    info(Number(episode) * 10),
  );
  getComments.mockImplementation(async () => rows());
  getEpisodes.mockResolvedValue([
    info(10),
    { ...info(20), episode: 99, type: 1 },
  ]);
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(entry.id);
});
it('loads Source discussions newest-first, independently sorts retained objects, and preserves them after refresh failure', async () => {
  await render();
  const original = state.comments;
  expect(original.map(c => c.content)).toEqual(['late', 'early']);
  await Renderer.act(async () => state.toggleSort());
  expect(state.comments[0]).toBe(original[1]);
  getComments.mockRejectedValueOnce(Error('offline'));
  await Renderer.act(async () => state.refresh());
  expect(state.error).toBe(true);
  expect(state.loading).toBe(false);
  expect(state.comments[0]).toBe(original[1]);
  expect(state.episodeInfo?.id).toBe(10);
});
it('invalidates an older episode lookup before it can request comments for a new playback selection', async () => {
  const slow = deferred<ReturnType<typeof info>>();
  getEpisode.mockReturnValueOnce(slow.promise);
  await render();
  await update({ episode: 2, selection: '0:1' });
  await Renderer.act(async () => slow.resolve(info(10)));
  expect(getComments.mock.calls.map(c => c[0])).toEqual([20]);
  expect(state.selected).toBe(2);
});
it('consumes a stale comment result after a selection change without replacing current discussions', async () => {
  const slow = deferred<ReturnType<typeof rows>>();
  getComments.mockReturnValueOnce(slow.promise);
  await render();
  await update({ episode: 2, selection: '0:1' });
  const current = state.comments;
  await Renderer.act(async () =>
    slow.resolve([{ createdAt: 1, content: 'stale', replies: [] }]),
  );
  expect(state.comments).toBe(current);
  expect(state.episodeInfo?.id).toBe(20);
});
it('Back cancels root episode-list loading and suppresses a late picker without inventing transport abort', async () => {
  const slow = deferred<ReturnType<typeof info>[]>();
  getEpisodes.mockReturnValueOnce(slow.promise);
  await render();
  await Renderer.act(async () => {
    void state.select();
  });
  expect(
    tree!.root.findAllByProps({ children: '分集列表加载中' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => {
    expect(sourceDialogRoutes.back()).toBe(true);
  });
  await Renderer.act(async () => slow.resolve([info(10)]));
  expect(tree!.root.findAllByType(SourceEpisodeCommentsPicker)).toHaveLength(0);
  expect(showSourceMessage).not.toHaveBeenCalled();
});
it('selects the1based list position rather than displayed sort and completes the choice before refreshing', async () => {
  await render();
  await Renderer.act(async () => {
    void state.select();
  });
  const picker = tree!.root.findByType(SourceEpisodeCommentsPicker);
  expect(picker.props.selected).toBe(1);
  await Renderer.act(async () => picker.props.onSelect(2));
  expect(state.selected).toBe(2);
  expect(getEpisode).toHaveBeenLastCalledWith(42, 2);
  expect(sourceDialogRoutes.current).toBeUndefined();
  expect(state.episodeInfo?.episode).toBe(2);
});
it('selecting the current discussion does not refresh it and dismissing the choice leaves it unchanged', async () => {
  await render();
  await Renderer.act(async () => {
    void state.select();
  });
  await Renderer.act(async () =>
    tree!.root.findByType(SourceEpisodeCommentsPicker).props.onSelect(1),
  );
  expect(getComments).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => {
    void state.select();
  });
  await Renderer.act(async () =>
    tree!.root.findByType(SourceEpisodeCommentsPicker).props.onClose(),
  );
  expect(state.selected).toBe(1);
  expect(getComments).toHaveBeenCalledTimes(1);
});
it('replacing playback selection cancels a pending choice and cannot navigate its stale result', async () => {
  await render();
  await Renderer.act(async () => {
    void state.select();
  });
  const choice = tree!.root.findByType(SourceEpisodeCommentsPicker).props
    .onSelect;
  await update({ episode: 3, selection: '0:2' });
  await Renderer.act(async () => choice(2));
  expect(state.selected).toBe(3);
  expect(getEpisode).toHaveBeenLastCalledWith(42, 3);
});
it('owner disposal consumes a late rejected episode-list request without a toast', async () => {
  const slow = deferred<ReturnType<typeof info>[]>();
  getEpisodes.mockReturnValueOnce(slow.promise);
  await render();
  await Renderer.act(async () => {
    void state.select();
  });
  await Renderer.act(async () => tree!.unmount());
  tree = undefined;
  await Renderer.act(async () => slow.reject(Error('late')));
  expect(showSourceMessage).not.toHaveBeenCalled();
  expect(sourceDialogRoutes.current).toBeUndefined();
});
it('suppresses duplicate opens and keeps the choice alive when the episodes tab covers discussions', async () => {
  await render();
  await Renderer.act(async () => {
    void state.select();
    void state.select();
  });
  expect(getEpisodes).toHaveBeenCalledTimes(1);
  await update({ enabled: false });
  expect(sourceDialogRoutes.current).toBeDefined();
  await Renderer.act(async () =>
    tree!.root.findByType(SourceEpisodeCommentsPicker).props.onSelect(2),
  );
  expect(state.selected).toBe(2);
});
it('reports Source empty episode list and reuses a nonempty discussion when revisiting its tab', async () => {
  await render();
  getEpisodes.mockResolvedValueOnce([]);
  await Renderer.act(async () => state.select());
  expect(showSourceMessage).toHaveBeenCalledWith('未找到分集列表');
  await update({ enabled: false });
  await update({ enabled: true });
  expect(getComments).toHaveBeenCalledTimes(1);
});
it('retains reply expansion and row identity across sorting and renders the Source retained-refresh failure state', async () => {
  await render({ panel: true });
  const first = tree!.root.findAllByType(UserCommentCard)[0];
  await Renderer.act(async () => first.props.onToggle());
  await Renderer.act(async () => state.toggleSort());
  const retained = tree!.root
    .findAllByType(UserCommentCard)
    .find(c => c.props.row === first.props.row)!;
  expect(retained.props.expanded).toBe(true);
  getComments.mockRejectedValueOnce(Error('offline'));
  await Renderer.act(async () => state.refresh());
  expect(
    tree!.root.findAllByProps({ children: '刷新失败，已保留现有讨论' }).length,
  ).toBeGreaterThan(0);
  expect(tree!.root.findAllByType(UserCommentCard)).toHaveLength(2);
});
it('keeps Source picker geometry and selected single-line versus two-line row semantics', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceEpisodeCommentsPicker
        episodes={[info(10), { ...info(20), name: '', nameCn: '' }]}
        selected={2}
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );
  });
  const surface = tree!.root.findByProps({ testID: 'episode-picker-surface' });
  expect(StyleSheet.flatten(surface.props.style)).toMatchObject({
    borderRadius: 28,
    maxHeight: 600,
  });
  const row = tree!.root
    .findAllByProps({ testID: 'episode-picker-row-20' })
    .find(n => n.props.onPress)!;
  expect(row.props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(row.props.style).height).toBe(72);
  expect(
    row.findAllByProps({ testID: 'episode-picker-row-subtitle' }),
  ).toHaveLength(0);
});
it('keeps the Source error retry StateAction padding and pressed shape animation', async () => {
  getComments.mockRejectedValueOnce(Error('offline'));
  await render({ panel: true });
  const body = tree!.root.findByProps({
    testID: 'episode-comments-retry-action',
  });
  expect(StyleSheet.flatten(body.props.style)).toMatchObject({
    minWidth: 64,
    minHeight: 48,
    paddingLeft: 24,
    paddingRight: 24,
    paddingVertical: 12,
  });
  const button = tree!.root
    .findAllByProps({ accessibilityLabel: '重新加载' })
    .find(n => n.props.onPressIn)!;
  await Renderer.act(async () => button.props.onPressIn());
  expect(
    require('react-native-reanimated').withTiming,
  ).toHaveBeenLastCalledWith(16, expect.objectContaining({ duration: 200 }));
});
it('completes discussion loading under development StrictMode effect replay', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <React.StrictMode>
        <Scene />
      </React.StrictMode>,
    );
  });
  expect(state.loading).toBe(false);
  expect(state.comments.map(c => c.content)).toEqual(['late', 'early']);
  expect(state.episodeInfo?.id).toBe(10);
});
