import React from 'react';
import Renderer from 'react-test-renderer';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { useRuleTestSession } from '@/services/rule-test-session';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const oldFetch = globalThis.fetch;
let tree: Renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  globalThis.fetch = oldFetch;
});
async function mount(chapter = false) {
  const rule = parsePluginRule({
    name: 'UI',
    baseURL: 'https://fixture.test',
    searchMode: 'api',
    searchApiConfig: { request: { url: 'https://fixture.test/search' } },
    ...(chapter
      ? {
          chapterMode: 'api',
          chapterApiConfig: {
            request: { url: 'https://fixture.test/chapter' },
          },
        }
      : {}),
  });
  const engine = new RuleEngine();
  let state!: ReturnType<typeof useRuleTestSession>;
  function Probe() {
    state = useRuleTestSession(rule, () => engine);
    return null;
  }
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  return () => state;
}
function response(raw: string, status = 200) {
  return {
    ok: status < 300,
    status,
    headers: new Headers(),
    text: async () => raw,
  } as Response;
}
test('real engine failure reaches UI, publishes no false trace and retry clears the error', async () => {
  globalThis.fetch = jest
    .fn()
    .mockResolvedValueOnce(response('{"data":[]}'))
    .mockResolvedValueOnce(
      response('{"data":[{"name":"Alpha","url":"/show"}]}'),
    );
  const state = await mount();
  await Renderer.act(async () => state().setKeyword(' Alpha '));
  await Renderer.act(async () => state().start());
  expect(state()).toMatchObject({
    hasRun: true,
    busy: false,
    search: null,
    roads: null,
    error: 'NoResultException: UI returned no search results',
  });
  await Renderer.act(async () => state().start());
  expect(state().error).toBe('');
  expect(state().search?.response.data).toEqual([
    { name: 'Alpha', src: '/show' },
  ]);
  expect(state().busy).toBe(false);
});
test('chapter failure retains successful search and retry restarts both real stages', async () => {
  const search = response('{"data":[{"name":"Alpha","url":"/show"}]}');
  globalThis.fetch = jest
    .fn()
    .mockResolvedValueOnce(search)
    .mockResolvedValueOnce(response('{}', 503))
    .mockResolvedValueOnce(search)
    .mockResolvedValueOnce(
      response(
        '{"data":{"roads":[{"name":"Line","episodes":[{"name":"1","url":"/play"}]}]}}',
      ),
    );
  const state = await mount(true);
  await Renderer.act(async () => state().setKeyword('Alpha'));
  await Renderer.act(async () => state().start());
  expect(state().search?.response.data).toHaveLength(1);
  expect(state().roads).toBeNull();
  expect(state().error).toContain(
    'ChapterErrorException: UI chapter query failed',
  );
  await Renderer.act(async () => state().start());
  expect(state().error).toBe('');
  expect(state().roads?.roads[0].data).toEqual(['https://fixture.test/play']);
  expect(globalThis.fetch).toHaveBeenCalledTimes(4);
});
test('Source NEXT LINE whitespace keyword does not send a request', async () => {
  globalThis.fetch = jest.fn();
  const state = await mount();
  await Renderer.act(async () => state().setKeyword('\u0085'));
  await Renderer.act(async () => state().start());
  expect(state().error).toBe('请输入一个番剧名称作为测试关键词。');
  expect(state().hasRun).toBe(false);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
