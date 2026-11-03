import React from 'react';
import Renderer from 'react-test-renderer';
import { useDanmakuSourceSheet } from '@/hooks/useDanmakuSourceSheet';
import * as api from '@/services/danmaku';
import { storage } from '@/services/storage';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';

let state: ReturnType<typeof useDanmakuSourceSheet>;
let tree: Renderer.ReactTestRenderer;
const load = jest.fn<Promise<boolean>, [api.DanmakuInteger]>(),
  applied = jest.fn(),
  close = jest.fn();
const anime = { animeId: 4, animeTitle: '测试番', typeDescription: 'TV' };
function Harness({ id = 42, initial = ' 测试 ' }) {
  state = useDanmakuSourceSheet({
    bangumiId: id,
    initialKeyword: initial,
    loadEpisode: load,
    onApplied: applied,
    onClose: close,
  });
  return null;
}
async function mount(id = 42, initial?: string) {
  await Renderer.act(async () => {
    tree = Renderer.create(<Harness id={id} initial={initial} />);
  });
}
async function episodes(count: number) {
  jest.spyOn(api, 'danmakuEpisodes').mockResolvedValue(
    Array.from({ length: count }, (_, i) => ({
      episodeId: i + 1,
      episodeTitle: i === 9 ? 'ΟΣ İSTANBUL' : `标题 ${i + 1}`,
    })),
  );
  await mount();
  await Renderer.act(async () => state.selectAnime(anime));
}
beforeEach(() => {
  jest.clearAllMocks();
  storage.remove('danmakuSearchHistory_42');
  storage.remove('danmakuSearchHistory_43');
  useSettingsStore.getState().reset();
  load.mockResolvedValue(true);
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  removeSourceToast();
});
test('starts at search with initial keyword and subject-specific recent history', async () => {
  storage.set('danmakuSearchHistory_42', JSON.stringify(['最近']));
  storage.set('danmakuSearchHistory_43', JSON.stringify(['另一番']));
  await mount();
  expect(state).toMatchObject({
    step: 'search',
    keyword: ' 测试 ',
    recent: ['最近'],
    loading: false,
    error: null,
  });
});
test('empty Source-trimmed keyword stays at search and does not issue a request or record history', async () => {
  const search = jest.spyOn(api, 'searchDanmakuSources');
  await mount(42, '\u0085 \n');
  await Renderer.act(async () => state.search());
  expect(state.error).toBe('请输入番剧名称');
  expect(state.step).toBe('search');
  expect(search).not.toHaveBeenCalled();
  expect(storage.getString('danmakuSearchHistory_42')).toBeUndefined();
});
test('search records unique recent keywords at front capped at five and preserves hasMore', async () => {
  storage.set(
    'danmakuSearchHistory_42',
    JSON.stringify(['一', '二', '测试', '三', '四', '五']),
  );
  const search = jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: true });
  await mount();
  await Renderer.act(async () => state.search());
  expect(search).toHaveBeenCalledWith('测试');
  expect(state).toMatchObject({
    step: 'anime',
    animes: [anime],
    hasMore: true,
    error: null,
    recent: ['测试', '一', '二', '三', '四'],
  });
  expect(JSON.parse(storage.getString('danmakuSearchHistory_42')!)).toEqual([
    '测试',
    '一',
    '二',
    '三',
    '四',
  ]);
});
test('private mode at search time leaves loaded recent history and persistence untouched', async () => {
  storage.set('danmakuSearchHistory_42', JSON.stringify(['最近']));
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [], hasMore: false });
  await mount();
  useSettingsStore.getState().set('privateMode', true);
  await Renderer.act(async () => state.search());
  expect(state.recent).toEqual(['最近']);
  expect(storage.getString('danmakuSearchHistory_42')).toBe('["最近"]');
  expect(state.error).toBe('未找到番剧');
});
test('history uses Source remove-first semantics when imported history contains duplicates', async () => {
  storage.set(
    'danmakuSearchHistory_42',
    JSON.stringify(['测试', '旧', '测试']),
  );
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockResolvedValue({ animes: [anime], hasMore: false });
  await mount();
  await Renderer.act(async () => state.search());
  expect(state.recent).toEqual(['测试', '旧', '测试']);
});
test('search failure keeps anime step with Source failure and back clears only the error/step', async () => {
  jest
    .spyOn(api, 'searchDanmakuSources')
    .mockRejectedValue(new Error('owned failure'));
  await mount();
  await Renderer.act(async () => state.search());
  expect(state).toMatchObject({
    step: 'anime',
    error: '搜索失败',
    loading: false,
  });
  await Renderer.act(async () => state.goBack());
  expect(state).toMatchObject({
    step: 'search',
    error: null,
    keyword: ' 测试 ',
  });
});
test.each([
  [25, false, false],
  [26, true, false],
  [100, true, false],
  [101, true, true],
])(
  'episode tools for %i entries have Source thresholds',
  async (count, tools, segments) => {
    await episodes(count as number);
    expect(state.showTools).toBe(tools);
    expect(state.showSegments).toBe(segments);
  },
);
test('filter matches one-based original ordinals and Dart simple lowercase, including Greek sigma and dotted I', async () => {
  await episodes(205);
  await Renderer.act(async () => state.selectSegment(101));
  expect(state.visibleEpisodes[0].episodeId).toBe(101);
  expect(state.visibleEpisodes).toHaveLength(100);
  await Renderer.act(async () => state.setFilter('οσ istanbul'));
  expect(state.segmentStart).toBeNull();
  expect(state.visibleEpisodes.map(e => e.episodeId)).toEqual([10]);
  await Renderer.act(async () => state.setFilter('205'));
  expect(state.visibleEpisodes.map(e => e.episodeId)).toEqual([205]);
  await Renderer.act(async () => state.selectSegment(201));
  expect(state.filter).toBe('');
  expect(state.visibleEpisodes.map(e => e.episodeId)).toEqual([
    201, 202, 203, 204, 205,
  ]);
});
test('jump clears filter, selects the hundred segment and requests the Source64-point row offset', async () => {
  await episodes(205);
  await Renderer.act(async () => {
    state.setFilter('missing');
    state.setJump('2x05');
  });
  expect(state.jump).toBe('205');
  await Renderer.act(async () => state.jumpToEpisode());
  expect(state).toMatchObject({
    filter: '',
    segmentStart: 201,
    jump: '',
    scrollRequest: { offset: 256, animated: true },
  });
  await Renderer.act(async () => state.selectSegment(null));
  expect(state.scrollRequest).toMatchObject({ offset: 0, animated: false });
});
test.each(['', '0', '206', '9999999999999999999999999999'])(
  'invalid jump %s leaves selection and emits the Source range',
  async value => {
    await episodes(205);
    await Renderer.act(async () => state.setJump(value));
    await Renderer.act(async () => state.jumpToEpisode());
    expect(state.segmentStart).toBeNull();
    expect(useSourceToast.getState().current?.message).toBe('集号范围：1–205');
  },
);
test.each([
  [true, '已切换弹幕源'],
  [false, '暂无弹幕'],
])(
  'manual apply completion %s enables from data, dismisses and reports result',
  async (has, message) => {
    load.mockResolvedValue(has as boolean);
    await episodes(1);
    await Renderer.act(async () =>
      state.selectEpisode(state.visibleEpisodes[0]),
    );
    expect(load).toHaveBeenCalledWith(1);
    expect(applied).toHaveBeenCalledWith(has);
    expect(close).toHaveBeenCalledTimes(1);
    expect(useSourceToast.getState().current?.message).toBe(message);
    expect(useSettingsStore.getState().settings.danmakuEnabledByDefault).toBe(
      false,
    );
  },
);
test('failed apply keeps episode list and allows retry with Source feedback', async () => {
  load.mockRejectedValue(new Error('owned failure'));
  await episodes(2);
  await Renderer.act(async () => state.selectEpisode(state.visibleEpisodes[0]));
  expect(state.loading).toBe(false);
  expect(state.episodes).toHaveLength(2);
  expect(close).not.toHaveBeenCalled();
  expect(applied).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current?.message).toBe('弹幕源切换失败');
});
test('closing a mounted sheet during manual fetch leaves controller completion owned but suppresses enable/dismiss/toast', async () => {
  let resolve!: (value: boolean) => void;
  load.mockReturnValue(
    new Promise(done => {
      resolve = done;
    }),
  );
  await episodes(2);
  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = state.selectEpisode(state.visibleEpisodes[0]);
  });
  expect(state.loading).toBe(true);
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    resolve(true);
    await pending;
  });
  expect(applied).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current).toBeNull();
});
test.each([
  ['empty', [], '暂无分集'],
  ['error', null, '分集加载失败'],
])(
  'episode load %s reports exact Source state',
  async (_label, entries, message) => {
    const request = jest.spyOn(api, 'danmakuEpisodes');
    if (entries) request.mockResolvedValue(entries as api.DanmakuEpisode[]);
    else request.mockRejectedValue(new Error('owned failure'));
    await mount();
    await Renderer.act(async () => state.selectAnime(anime));
    expect(state).toMatchObject({
      step: 'episode',
      animeTitle: '测试番',
      error: message,
      loading: false,
    });
    await Renderer.act(async () => state.goBack());
    expect(state).toMatchObject({ step: 'anime', error: null });
  },
);
