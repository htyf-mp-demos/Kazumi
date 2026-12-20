import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, StyleSheet, Dimensions } from 'react-native';
import { useSourceEpisodeComments } from '@/hooks/useSourceEpisodeComments';
import { SourceEpisodeCommentsPicker } from '@/components/SourceEpisodeCommentsPicker';
import { AppIcon } from '@/components/AppIcon';
import { SourceEpisodeComments } from '@/components/SourceEpisodeComments';
import { UserCommentCard } from '@/components/UserCommentCard';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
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
jest.mock('@/components/SourceRouteBottomSheet',()=>({
  SourceRouteBottomSheet:({children,onClose,...rest}:any)=><MockView {...rest} testID="episode-picker-surface"><MockView testID="episode-picker-barrier" {...{onPress:onClose}}/>{children}</MockView>,
}));
jest.mock('react-native-reanimated', () => ({
  FadeIn:{duration:(duration:number)=>({easing:()=>({duration})})},
  FadeOut:{duration:(duration:number)=>({easing:()=>({duration})})},
  ...require('../test-support/image-field-native-mock.cjs'),
  Easing: { bezier: require('react-native').Easing.bezier, linear: (t: number) => t, cubic: (t: number) => t ** 3, out: (fn: Function) => (t: number) => 1 - fn(1 - t) },
  LinearTransition: { duration: (duration: number) => ({ easing: (ease: Function) => ({ duration, ease }) }) },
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
  FlutterLoadingIndicator: MockView,
}));
jest.mock('@/components/UserCommentCard', () => ({
  UserCommentSkeleton: () => <MockView testID="discussion-bone" />,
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
it('uses the matching rounded sort glyph and disables sorting for one comment', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 320, height: 700, fontScale: 1, scale: 2 });
  await render({ panel: true });
  const sort = (label: string) =>
    tree!.root.findAllByProps({ accessibilityLabel: label })
      .find(node => typeof node.props.onPress === 'function')!;
  expect(sort('最新优先').findByType(AppIcon).props.name).toBe('arrowDownwardRounded');
  await Renderer.act(async () => sort('最新优先').props.onPress());
  expect(sort('最早优先').findByType(AppIcon).props.name).toBe('arrowUpwardRounded');
  expect(state.comments.map(comment => comment.content)).toEqual(['early', 'late']);
  getComments.mockResolvedValueOnce(rows().slice(0, 1));
  await Renderer.act(async () => state.refresh());
  expect(sort('最早优先').props.disabled).toBe(true);
});
it('opens the discussion episode picker from the full M3 selector card', async () => {
  await render({ panel: true });
  const card = tree!.root.findAllByProps({
    accessibilityLabel: '切换讨论分集，EP 1，标题10',
  }).find(node => typeof node.props.onPress === 'function')!;
  expect(card.findByType(AppIcon).props.name).toBe('unfoldMore');
  const transition = card.find(node => node.props.layout?.duration === 200);
  expect(transition.props.layout.ease(0.5)).toBeCloseTo(0.8751, 3);
  await Renderer.act(async () => {
    card.props.onLayout({ nativeEvent: { layout: { width: 320, height: 64 } } });
    card.props.onPressIn({ nativeEvent: { locationX: 15, locationY: 32 } });
    card.props.onPressOut();
    card.props.onPress();
  });
  expect(getEpisodes).toHaveBeenCalledTimes(1);
});
it('offers latest and earliest as a connected choice in a wider comments pane', async () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 402, height: 874, fontScale: 1, scale: 3 });
  await render({ panel: true });
  const sort = (label: string) => tree!.root.findAllByProps({ accessibilityLabel: label })
    .find(node => typeof node.props.onPress === 'function')!.props;
  expect(sort('最新').accessibilityState.selected).toBe(true);
  await Renderer.act(async () => sort('最早').onPress());
  expect(sort('最早').accessibilityState.selected).toBe(true);
});
it('keeps the tonal refresh action disabled while a refresh is pending', async () => {
  await render({ panel: true });
  const pending = deferred<ReturnType<typeof rows>>();
  getComments.mockReturnValueOnce(pending.promise);
  const button = (label: string) =>
    tree!.root.findAllByProps({ accessibilityLabel: label })
      .find(node => typeof node.props.onPress === 'function')!;
  await Renderer.act(async () => button('刷新评论').props.onPress());
  expect(button('正在加载评论').props.accessibilityState).toMatchObject({
    disabled: true,
    busy: true,
  });
  await Renderer.act(async () => pending.resolve(rows()));
  expect(button('刷新评论').props.accessibilityState.disabled).toBe(false);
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
    tree!.root.findAllByProps({ accessibilityLabel: '正在加载分集列表' }).length,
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
  const filter = tree!.root.findAllByProps({accessibilityLabel:'SP'}).find(n=>n.props.onPress)!;
  await Renderer.act(async()=>filter.props.onPress());
  expect(tree!.root.findAllByProps({testID:'episode-picker-row-10'})).toHaveLength(0);
  const special = tree!.root.findAllByProps({accessibilityLabel:'SP 99，标题20'}).find(n=>n.props.onPress)!;
  await Renderer.act(async()=>special.props.onPress());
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
  await Renderer.act(async () => {void state.select();});
  expect(tree!.root.findAllByProps({ children: '未找到分集列表' }).length).toBeGreaterThan(0);
  await Renderer.act(async () => {sourceDialogRoutes.back();});
  await update({ enabled: false });
  await update({ enabled: true });
  expect(getComments).toHaveBeenCalledTimes(1);
});
it('resets the scroll view on sort and preserves discussion data after a refresh failure', async () => {
  await render({ panel: true });
  const scroll = tree!.root.findAllByProps({ testID: 'episode-comments-scroll' })[0];
  const first = tree!.root.findAllByType(UserCommentCard)[0];
  const firstRow = first.props.row;
  await Renderer.act(async () => first.props.onToggle());
  await Renderer.act(async () => state.toggleSort());
  expect(tree!.root.findAllByProps({ testID: 'episode-comments-scroll' })[0])
    .not.toBe(scroll);
  const retained = tree!.root
    .findAllByType(UserCommentCard)
    .find(c => c.props.row === firstRow)!;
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
        loadEpisodes={async()=>[info(10), { ...info(20), name: '', nameCn: '' }]}
        selected={2}
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );
  });
  const surface = tree!.root.findByProps({ testID: 'episode-picker-surface' });
  expect(surface.props).toMatchObject({
    expanded:true,
    heightFactor:0.78,
  });
  const row = tree!.root
    .findAllByProps({ testID: 'episode-picker-row-20' })
    .find(n => n.props.onPress && n.props.accessibilityState)!;
  expect(row.props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(row.props.style).minHeight).toBe(56);
  expect(row.props.accessibilityLabel).toBe('EP 2，第 2 集');
  expect(
    row.findAllByProps({ testID: 'episode-picker-row-subtitle' }),
  ).toHaveLength(0);
});
it('ignores episode selection and dismissal queued before the picker was covered', async () => {
  const onSelect = jest.fn(), onClose = jest.fn(), episodes = [info(20)];
  type Route = NonNullable<React.ContextType<typeof SourceDialogRouteContext>>;
  const progress = { value: 1 } as Route['progress'];
  const view = (isCurrent: boolean) => (
    <SourceDialogRouteContext.Provider value={{ id: 222, progress, isCurrent, reversing: false }}>
      <SourceEpisodeCommentsPicker loadEpisodes={async()=>episodes} selected={0} onSelect={onSelect} onClose={onClose} />
    </SourceDialogRouteContext.Provider>
  );
  const press = (testID: string) => tree!.root.findAllByProps({ testID })
    .find(node => node.props.onPress)!.props.onPress;
  await Renderer.act(async () => { tree = Renderer.create(view(true)); });
  const oldRow = press('episode-picker-row-20');
  const oldBarrier = press('episode-picker-barrier');
  await Renderer.act(async () => tree!.update(view(false)));
  await Renderer.act(async () => tree!.update(view(true)));
  await Renderer.act(async () => { oldRow(); oldBarrier(); });
  expect(onSelect).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await Renderer.act(async () => { press('episode-picker-row-20')(); press('episode-picker-barrier')(); });
  expect(onSelect).toHaveBeenCalledWith(1);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('renders only an initial window for long episode lists and returns the source list position', async () => {
  const onSelect = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceEpisodeCommentsPicker
        loadEpisodes={async()=>Array.from({ length: 500 }, (_, index) => info((index + 1) * 10))}
        selected={2}
        onSelect={onSelect}
        onClose={jest.fn()}
      />,
    );
  });
  expect(tree!.root.findAllByProps({ testID: 'episode-picker-row-5000' })).toHaveLength(0);
  const row = tree!.root.findAllByProps({ testID: 'episode-picker-row-20' })
    .find(node => node.props.onPress)!;
  await Renderer.act(async () => row.props.onPress());
  expect(onSelect).toHaveBeenCalledWith(2);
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

it('positions the selected discussion a quarter viewport down only on the initial list', async () => {
  const { FlatList } = require('react-native');
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  try {
    const episodes = Array.from({length: 120}, (_, index) => ({
      ...info((index + 1) * 10), type: index % 2,
    }));
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceEpisodeCommentsPicker
        selected={98} loadEpisodes={async () => episodes}
        onSelect={jest.fn()} onClose={jest.fn()} />);
    });
    const layout = () => tree!.root.findByType(FlatList).props.onLayout({
      nativeEvent: { layout: { height: 400 } },
    });
    await Renderer.act(async () => layout());
    expect(scroll).toHaveBeenCalledWith({index: 97, animated: false, viewOffset: 100});
    for (const accessibilityLabel of ['SP', '全部']) {
      const filter = tree!.root.findAllByProps({accessibilityLabel}).find(n => n.props.onPress)!;
      await Renderer.act(async () => filter.props.onPress());
      await Renderer.act(async () => layout());
    }
    expect(scroll).toHaveBeenCalledTimes(1);
  } finally {
    scroll.mockRestore();
  }
});

it('keeps the discussion heading and count on one line beside the sort controls', async () => {
  await render({ panel: true });
  const toolbar = tree!.root.findByProps({ testID: 'episode-comments-toolbar' });
  const heading = toolbar.findAllByProps({ children: '讨论' })[0];
  expect(heading.props.numberOfLines).toBe(1);
  expect(toolbar.props.style.gap).toBe(8);
  const count = toolbar.findByProps({ testID: 'episode-comments-count' });
  expect(count.findAllByProps({ numberOfLines: 1 }).length).toBeGreaterThan(0);
});

it('mounts a window of comments instead of building the full episode during rotation', async () => {
  getComments.mockResolvedValueOnce(Array.from({ length: 162 }, (_, i) => ({
    createdAt: i + 1, content: String(i), replies: [],
  })));
  await render({ panel: true });
  expect(state.comments).toHaveLength(162);
  const cards = tree!.root.findAllByType(UserCommentCard);
  expect(cards.length).toBeGreaterThan(0);
  expect(cards.length).toBeLessThan(162);
});

it('shows four loading placeholders and lets an empty discussion open the picker', async () => {
  const pending = deferred<ReturnType<typeof rows>>();
  getComments.mockReturnValueOnce(pending.promise);
  await render({ panel: true });
  expect(tree!.root.findAllByType(require('@/components/UserCommentCard').UserCommentSkeleton)).toHaveLength(4);
  await Renderer.act(async () => pending.resolve([]));
  const button = tree!.root.findAllByProps({ accessibilityLabel: '切换分集' }).find(n => n.props.onPress)!;
  await Renderer.act(async () => { button.props.onPress(); });
  expect(tree!.root.findAllByType(SourceEpisodeCommentsPicker)).toHaveLength(1);
});

it('restores the same comment across panel widths, ignoring old scroll events and resetting on sort', async () => {
  const { FlatList } = require('react-native');
  const list = () => tree!.root.findByType(FlatList);
  const cell = (index: number) => tree!.root.findAllByType(list().props.CellRendererComponent)
    .find(node => node.props.index === index)!.findAll(node => typeof node.props.onLayout === 'function')[1];
  const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, width: 300, y, height } } });
  const scroll = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } });
  await render({ panel: true });
  const old = list().props;
  await Renderer.act(async () => {
    tree!.root.findAllByType(UserCommentCard)[1].props.onToggle();
    cell(1).props.onLayout(layout(260, 160));
    old.onScrollBeginDrag();
    old.onScroll(scroll(300));
  });
  expect(state.position.anchor).toEqual({ index: 1, fraction: 0.25 });
  await update({ panel: false });
  await update({ panel: true });
  expect(list().props.initialScrollIndex).toBe(1);
  expect(tree!.root.findAllByType(UserCommentCard).some(n => n.props.expanded)).toBe(true);
  const restore = jest.spyOn(list().instance, 'scrollToOffset').mockImplementation(() => {});
  try {
    await Renderer.act(async () => {
      old.onScroll(scroll(0));
      cell(1).props.onLayout(layout(340, 240));
    });
    expect(restore).toHaveBeenCalledWith({ offset: 400, animated: false });
    expect(state.position.anchor?.index).toBe(1);
    await Renderer.act(async () => {
      list().props.onScrollBeginDrag();
      cell(1).props.onLayout(layout(360, 240));
    });
    expect(restore).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => state.toggleSort());
    expect(list().props.initialScrollIndex).toBeUndefined();
  } finally {
    restore.mockRestore();
  }
});

it('uses the rotated viewport for a pending reveal and retires the previous filter rows', async () => {
  jest.useFakeTimers();
  const { FlatList } = require('react-native');
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  const offset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  try {
    const onSelect = jest.fn();
    const episodes = Array.from({ length: 120 }, (_, i) => ({ ...info(i + 1), type: i % 2 }));
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceEpisodeCommentsPicker selected={98} loadEpisodes={async () => episodes}
        onSelect={onSelect} onClose={jest.fn()} />);
    });
    const old = tree!.root.findByType(FlatList).props;
    const first = tree!.root.findAllByProps({ testID: 'episode-picker-row-1' }).find(n => n.props.onPress)!.props.onPress;
    const fail = () => old.onScrollToIndexFailed({ index: 97, averageItemLength: 60 });
    await Renderer.act(async () => {
      old.onLayout({ nativeEvent: { layout: { height: 400 } } });
      fail();
      fail();
      old.onLayout({ nativeEvent: { layout: { height: 240 } } });
      jest.advanceTimersByTime(80);
    });
    expect(offset).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledTimes(2);
    expect(scroll).toHaveBeenLastCalledWith({ index: 97, animated: false, viewOffset: 60 });
    await Renderer.act(async () => {
      old.onLayout({ nativeEvent: { layout: { height: 0 } } });
      old.onLayout({ nativeEvent: { layout: { height: 320 } } });
      fail();
      old.onScrollBeginDrag();
      jest.advanceTimersByTime(80);
    });
    expect(scroll).toHaveBeenCalledTimes(2);
    const filter = tree!.root.findAllByProps({ accessibilityLabel: 'SP' }).find(n => n.props.onPress)!;
    await Renderer.act(async () => filter.props.onPress());
    await Renderer.act(async () => first());
    expect(onSelect).not.toHaveBeenCalled();
    const current = tree!.root.findAllByProps({ testID: 'episode-picker-row-2' }).find(n => n.props.onPress)!;
    await Renderer.act(async () => current.props.onPress());
    expect(onSelect).toHaveBeenCalledWith(2);
  } finally {
    offset.mockRestore();
    scroll.mockRestore();
    jest.useRealTimers();
  }
});
