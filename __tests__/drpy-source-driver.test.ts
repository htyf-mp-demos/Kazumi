import { DrpySourceDriver, drpySourceFromWorker } from '@/collector/script/drpy-source-driver';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';

it('passes the search result and episode IDs unchanged through search, detail and play', async () => {
  const source = {
    search: jest.fn(async () => ({ list: [{ vod_name: '番剧', vod_id: 'kind$123' }] })),
    detail: jest.fn(async () => ({ list: [{ vod_play_from: 'line-a$$$line-b', vod_play_url: '第1集$opaque$1$$$第2集$opaque$2' }] })),
    play: jest.fn(async () => ({ parse: 1, url: 'https://example.test/watch', header: { Referer: 'https://example.test' } })),
  };
  const driver = new DrpySourceDriver('测试', source);
  const search = await driver.search('番剧');
  const roads = await driver.fetchRoads(search.data[0].src);
  const plan = await driver.play(roads, 1, 0);
  expect(source.search).toHaveBeenCalledWith('番剧', false, 1);
  expect(source.detail).toHaveBeenCalledWith('kind$123');
  expect(source.play).toHaveBeenCalledWith('line-b', 'opaque$2', ['line-a', 'line-b']);
  expect(plan).toEqual({
    parse: 1, jx: 0,
    candidates: [{ name: '', url: 'https://example.test/watch' }],
    headers: { Referer: 'https://example.test' },
  });
});

it('retains numeric search IDs for subsequent detail requests', async () => {
  const source = {
    search: jest.fn(async () => ({ list: [
      { vod_name: '数字编号', vod_id: 12345 },
      { vod_name: '零编号', vod_id: 0 },
      { vod_name: '不安全编号', vod_id: Number.MAX_SAFE_INTEGER + 1 },
    ] })),
    detail: jest.fn(async () => ({ list: [{ vod_play_from: 'line', vod_play_url: '第1集$episode' }] })),
    play: jest.fn(async () => ({ parse: 0, url: 'https://example.test/video' })),
  };
  const driver = new DrpySourceDriver('测试', source);
  const result = await driver.search('数字');
  expect(result.data).toEqual([
    { name: '数字编号', src: '12345' },
    { name: '零编号', src: '0' },
  ]);
  const roads = await driver.fetchRoads(result.data[0].src);
  expect(source.detail).toHaveBeenCalledWith('12345');
  expect(roads[0].data).toEqual(['episode']);
});

it('stops waiting when cancelled and consumes a late source result', async () => {
  let resolve!: (value: unknown) => void;
  const source = {
    search: jest.fn(() => new Promise<unknown>(done => { resolve = done; })),
    detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({})),
  };
  const driver = new DrpySourceDriver('测试', source), control = new AbortController();
  const pending = driver.search('番剧', control.signal);
  control.abort('cancelled');
  await expect(pending).rejects.toBe('cancelled');
  resolve({ list: [{ vod_name: '迟到', vod_id: 'id' }] });
});

it('rejects invalid selection without calling the source', async () => {
  const source = {
    search: jest.fn(async () => ({})),
    detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({})),
  };
  const driver = new DrpySourceDriver('测试', source);
  await expect(driver.play([], 0, 0)).rejects.toThrow();
  expect(source.play).not.toHaveBeenCalled();
});

it('forwards cancellation into a queued worker call without interrupting the active source search', async () => {
  const sent: string[] = [], terminate = jest.fn();
  const session = new ScriptWorkerSession({ send: value => sent.push(value), terminate }, 1000);
  session.receive('{"type":"ready"}');
  const driver = new DrpySourceDriver('规则', drpySourceFromWorker(session));
  const search = driver.search('番剧');
  const controller = new AbortController();
  const detail = driver.fetchRoads('id', controller.signal);
  const rejected = expect(detail).rejects.toBe('cancelled');
  controller.abort('cancelled');
  await rejected;
  expect(terminate).not.toHaveBeenCalled();
  expect(sent).toHaveLength(1);
  session.receive('{"type":"result","id":1,"ok":true,"value":{"list":[{"vod_name":"番剧","vod_id":"id"}]}}');
  await expect(search).resolves.toMatchObject({ data: [{ name: '番剧', src: 'id' }] });
  expect(sent).toHaveLength(1);
  session.dispose();
});

it('stops the actual Worker when the active driver call is cancelled', async () => {
  const terminate = jest.fn();
  const session = new ScriptWorkerSession({ send: jest.fn(), terminate }, 1000);
  session.receive('{"type":"ready"}');
  const driver = new DrpySourceDriver('规则', drpySourceFromWorker(session));
  const controller = new AbortController();
  const search = driver.search('番剧', controller.signal);
  const rejected = expect(search).rejects.toBe('cancelled');
  controller.abort('cancelled');
  await rejected;
  expect(terminate).toHaveBeenCalledTimes(1);
  await expect(session.call('search', [])).rejects.toThrow(/关闭/);
});
