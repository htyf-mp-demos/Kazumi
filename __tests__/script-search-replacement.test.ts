import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createScriptRuntime } from '@/collector/script/script-runtime';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { SourceSearchSession } from '@/services/source-search';

const rule = { ...createEmptyPluginRule(), name: 'script', baseUrl: 'https://site.test',
  scriptSource: { format: 'drpy3' as const, code: 'source' } };
const flush = async (count = 60) => { for (let i = 0; i < count; i++) await Promise.resolve(); };

it('starts the replacement script search without waiting for the stale search', async () => {
  const started: string[] = [], published: any[] = [];
  const open = jest.fn(async () => {
    let worker!: ScriptWorkerSession;
    worker = new ScriptWorkerSession({
      send: script => {
        const request = JSON.parse(script.slice('window.__kazumiWorkerRequest('.length, -8));
        const word = request.args[0] as string;
        started.push(word);
        if (word === 'new') Promise.resolve().then(() => worker.receive(JSON.stringify({
          type: 'result', id: request.id, ok: true,
          value: { list: [{ vod_id: 'new-id', vod_name: 'new-result' }] },
        })));
      }, terminate: jest.fn(),
    }, 10000);
    worker.receive('{"type":"ready"}');
    return { get closed() { return worker.isClosed; },
      call: (method: string, args: unknown[], signal?: AbortSignal) => worker.call(method, args, signal),
      dispose: () => worker.dispose() };
  });
  const runtime = createScriptRuntime(open);
  const driver = await runtime.driver(rule);
  const session = new SourceSearchSession((_rule, word, signal) => driver.search(word, signal),
    group => published.push(group), { markSearchValid: jest.fn() });
  const old = session.query(rule, 'old');
  await flush();
  const replacement = session.query(rule, 'new');
  try {
    await flush();
    expect(started).toEqual(['old', 'new']);
    await replacement;
    expect(published.at(-1)).toMatchObject({ keyword: 'new', status: 'success',
      response: { data: [{ src: 'new-id', name: 'new-result' }] } });
    expect(published.some(group => group.keyword === 'old' && group.status !== 'pending')).toBe(false);
    expect(open).toHaveBeenCalledTimes(2);
  } finally {
    session.dispose();
    runtime.dispose();
    await Promise.allSettled([old, replacement]);
  }
});

it('aborts script searches independently and cancels the remaining work on disposal', async () => {
  const calls: { name: string; signal: AbortSignal }[] = [];
  const session = new SourceSearchSession((r, _word, signal) => {
    calls.push({ name: r.name, signal });
    return new Promise(() => {});
  }, () => {}, { markSearchValid: jest.fn() });
  void session.query(rule, 'old');
  void session.query({ ...rule, name: 'other' }, 'other');
  void session.query(rule, 'new');
  expect(calls.map(call => call.signal.aborted)).toEqual([true, false, false]);
  session.dispose();
  expect(calls.every(call => call.signal.aborted)).toBe(true);
});
