import React from 'react';
import Renderer from 'react-test-renderer';
import { useRuleTestSession } from '@/services/rule-test-session';
import { createEmptyPluginRule, type PluginRule } from '@/collector/models/plugin-rule';
import type { RuleEngine } from '@/collector/engine/rule-engine';

const trees: Renderer.ReactTestRenderer[] = [];
afterEach(async () => {
  await Renderer.act(async () =>
    trees.splice(0).forEach(tree => tree.unmount()),
  );
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  return {
    promise: new Promise<T>(done => {
      resolve = done;
    }),
    resolve: (value: T) => resolve(value),
  };
}
const searchResult = (name = 'owned', src = '/chapter') => ({
  raw: 'response',
  response: { pluginName: 'owned-rule', data: [{ name, src }] },
  fragments: ['fragment'],
  diagnostics: [],
});
async function mount(
  engine: Pick<RuleEngine, 'traceSearch' | 'traceRoads'>,
  rule: PluginRule = { ...createEmptyPluginRule(), chapterMode: 'api' },
) {
  let current!: ReturnType<typeof useRuleTestSession>;
  function Probe() {
    current = useRuleTestSession(rule, () => engine as RuleEngine);
    return null;
  }
  await Renderer.act(async () => {
    trees.push(Renderer.create(<Probe />));
  });
  return () => current;
}

it('tests script chapters even when XPath and API chapter fields are empty', async () => {
  const rule = { ...createEmptyPluginRule(), scriptSource: { format: 'drpy3' as const, code: 'fixture' } };
  const traceRoads = jest.fn(async () => ({ raw: 'detail', roads: [], diagnostics: [] }));
  const engine = { traceSearch: jest.fn(async () => searchResult('番剧', 'opaque$id')), traceRoads };
  const state = await mount(engine, rule);
  await Renderer.act(async () => state().setKeyword('番剧'));
  await Renderer.act(async () => state().start());
  expect(state().needChapter).toBe(true);
  expect(traceRoads).toHaveBeenCalledWith(rule, 'opaque$id', expect.any(AbortSignal));
  expect(state().roads?.raw).toBe('detail');
});

it('validates keywords, prevents duplicate submissions, and resets all results while retaining the keyword', async () => {
  const pending = deferred<Awaited<ReturnType<RuleEngine['traceSearch']>>>();
  const engine = {
    traceSearch: jest.fn<
      ReturnType<RuleEngine['traceSearch']>,
      Parameters<RuleEngine['traceSearch']>
    >(() => pending.promise),
    traceRoads: jest.fn(),
  };
  const state = await mount(engine);
  await Renderer.act(async () => state().start());
  expect(state()).toMatchObject({
    hasRun: false,
    error: '请输入一个番剧名称作为测试关键词。',
  });
  await Renderer.act(async () => state().setKeyword(' fixture '));
  expect(state().error).toBe('');
  let run!: Promise<void>;
  await Renderer.act(async () => {
    run = state().start();
    void state().start();
  });
  expect(engine.traceSearch).toHaveBeenCalledTimes(1);
  const signal = engine.traceSearch.mock.calls[0][2];
  await Renderer.act(async () => state().reset());
  expect(signal?.aborted).toBe(true);
  expect(state()).toMatchObject({
    keyword: ' fixture ',
    hasRun: false,
    busy: false,
    search: null,
    roads: null,
    fragment: null,
  });
  await Renderer.act(async () => {
    pending.resolve(searchResult());
    await run;
  });
  expect(state().search).toBeNull();
  expect(engine.traceRoads).not.toHaveBeenCalled();
});

it('retains a new run when an old chapter resolver ignores cancellation and finishes late', async () => {
  const old = deferred<Awaited<ReturnType<RuleEngine['traceRoads']>>>();
  const newRoads = {
    raw: 'new chapter',
    roads: [],
    diagnostics: ['new diagnostic'],
  };
  const engine = {
    traceSearch: jest.fn(async () => searchResult()),
    traceRoads: jest
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(newRoads),
  };
  const state = await mount(engine);
  await Renderer.act(async () => state().setKeyword('fixture'));
  let first!: Promise<void>;
  await Renderer.act(async () => {
    first = state().start();
  });
  expect(engine.traceRoads).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => state().reset());
  await Renderer.act(async () => state().start());
  await Renderer.act(async () => {
    old.resolve({ raw: 'stale chapter', roads: [], diagnostics: [] });
    await first;
  });
  expect(state()).toMatchObject({ hasRun: true, busy: false, roads: newRoads });
});

it('does not request chapters for an empty first URL and aborts an active request on unmount', async () => {
  const pending = deferred<Awaited<ReturnType<RuleEngine['traceSearch']>>>();
  const engine = {
    traceSearch: jest
      .fn()
      .mockResolvedValueOnce(searchResult('no URL', ''))
      .mockReturnValueOnce(pending.promise),
    traceRoads: jest.fn(),
  };
  const state = await mount(engine);
  await Renderer.act(async () => state().setKeyword('fixture'));
  await Renderer.act(async () => state().start());
  expect(state()).toMatchObject({ busy: false, hasRun: true, roads: null });
  expect(engine.traceRoads).not.toHaveBeenCalled();
  let run!: Promise<void>;
  await Renderer.act(async () => {
    run = state().start();
  });
  const signal = engine.traceSearch.mock.calls[1][2];
  await Renderer.act(async () =>
    trees.splice(0).forEach(tree => tree.unmount()),
  );
  expect(signal?.aborted).toBe(true);
  await Renderer.act(async () => {
    pending.resolve(searchResult());
    await run;
  });
  expect(engine.traceRoads).not.toHaveBeenCalled();
});
