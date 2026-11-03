import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';

const scriptRule = {
  ...parsePluginRule({ name: '脚本源', baseURL: 'https://fixture.test' }),
  scriptSource: { format: 'drpy3' as const, code: 'fixture' },
};

it('parses JSON-string search, detail and play results while retaining their original traces', async () => {
  const searchText = JSON.stringify({list:[{vod_id:'a$b',vod_name:'测试'}]});
  const detailText = JSON.stringify({list:[{vod_play_from:'line',vod_play_url:'第1集$token'}]});
  const source = {search:jest.fn(async () => searchText),detail:jest.fn(async () => detailText),
    play:jest.fn(async () => JSON.stringify({parse:0,url:'https://media.test/a.m3u8'})),
    proxy:jest.fn(async () => JSON.stringify([302,'text/plain','',{Location:'https://media.test/a.m3u8'}]))};
  const driver = new DrpySourceDriver(scriptRule.name, source);
  const search = await driver.traceSearch('测试');
  const detail = await driver.traceRoads(search.response.data[0].src);
  expect(search.raw).toBe(searchText);
  expect(detail.raw).toBe(detailText);
  expect((await driver.play(detail.roads,0,0)).candidates[0].url).toBe('https://media.test/a.m3u8');
  expect(await driver.proxy({do:'js'})).toEqual([302,'text/plain','',{Location:'https://media.test/a.m3u8'}]);
});

it('uses the same rule engine for script search, roads and the selected opaque episode', async () => {
  const source = {
    search: jest.fn(async () => ({ list: [{ vod_id: 'kind$id', vod_name: '番剧' }] })),
    detail: jest.fn(async () => ({ list: [{
      vod_play_from: '线路一$$$线路二',
      vod_play_url: '第1集$opaque$one$$$第2集$opaque$two',
    }] })),
    play: jest.fn(async () => ({ parse: 0, url: 'https://media.test/2.m3u8', header: { Referer: 'https://fixture.test/' } })),
  };
  const driver = new DrpySourceDriver(scriptRule.name, source);
  const acquire = jest.fn(async () => driver);
  const engine = new RuleEngine(undefined, undefined, undefined, undefined, acquire);
  const search = await engine.search(scriptRule, '番剧');
  const roads = await engine.fetchRoads(scriptRule, search.data[0].src);
  const result = await engine.resolveVideo(scriptRule, roads[1].data[0], {
    scriptSelection: { roads, roadIndex: 1, episodeIndex: 0 },
  });
  expect(source.detail).toHaveBeenCalledWith('kind$id');
  expect(source.play).toHaveBeenCalledWith('线路二', 'opaque$two', ['线路一', '线路二']);
  expect(result).toMatchObject({ url: 'https://media.test/2.m3u8', headers: { Referer: 'https://fixture.test/' } });
  const searchTrace = await engine.traceSearch(scriptRule, '番剧');
  const roadTrace = await engine.traceRoads(scriptRule, search.data[0].src);
  expect(JSON.parse(searchTrace.raw).list[0].vod_id).toBe('kind$id');
  expect(JSON.parse(roadTrace.raw).list[0].vod_play_from).toBe('线路一$$$线路二');
  expect(roadTrace.roads).toEqual(roads);
});

it('rejects a stale episode selection and never interprets its ID as a URL', async () => {
  const source = {
    search: jest.fn(async () => ({})), detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({ parse: 0, url: 'https://media.test/video' })),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  await expect(engine.resolveVideo(scriptRule, 'old-id', {
    scriptSelection: { roads: [{ name:'A', playFlag:'A', data:['new-id'], identifier:['1'] }], roadIndex:0, episodeIndex:0 },
  })).rejects.toThrow();
  expect(source.play).not.toHaveBeenCalled();
});

it('propagates cancellation while acquiring a source and does not start a late search', async () => {
  let finish!: (driver: DrpySourceDriver) => void;
  const source = {
    search: jest.fn(async () => ({ list: [] })),
    detail: jest.fn(async () => ({})), play: jest.fn(async () => ({})),
  };
  const acquire = jest.fn(() => new Promise<DrpySourceDriver>(resolve => { finish = resolve; }));
  const engine = new RuleEngine(undefined, undefined, undefined, undefined, acquire);
  const control = new AbortController();
  const pending = engine.search(scriptRule, '动画', control.signal);
  control.abort('cancelled');
  await expect(pending).rejects.toBe('cancelled');
  finish(new DrpySourceDriver(scriptRule.name, source));
  await Promise.resolve();
  expect(source.search).not.toHaveBeenCalled();
});

it('keeps empty search and unavailable runtime distinguishable', async () => {
  const source = {
    search: jest.fn(async () => ({ list: [] })),
    detail: jest.fn(async () => ({})), play: jest.fn(async () => ({})),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  await expect(engine.search(scriptRule, '动画')).rejects.toMatchObject({ name: 'NoResultError' });
  await expect(new RuleEngine().search(scriptRule, '动画')).rejects.toMatchObject({ name: 'SearchError' });
});

it('sends a script playback page through the existing sniffer with the requested offset', async () => {
  const source = {
    search: jest.fn(async () => ({})), detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({ parse: 1, url: 'https://fixture.test/watch', header: { 'User-Agent': 'RuleAgent' } })),
  };
  const sniffer = {
    resolve: jest.fn(async () => ({ url: 'https://media.test/video.m3u8', headers: {}, offset: 0, type: 'online' as const })),
    cancel: jest.fn(),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, sniffer,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  const result = await engine.resolveVideo(scriptRule, 'opaque', {
    offset: 20, scriptSelection: { roads, roadIndex:0, episodeIndex:0 },
  });
  expect(sniffer.resolve).toHaveBeenCalledWith('https://fixture.test/watch', {
    offset:20, pageSession: { cookie:'', userAgent:'RuleAgent' },
  });
  expect(result).toMatchObject({ url:'https://media.test/video.m3u8', offset:20, headers:{ 'User-Agent':'RuleAgent' } });
});

it('uses the next video candidate when the first requires an unavailable proxy', async () => {
  const source = {
    search: jest.fn(async () => ({})), detail: jest.fn(async () => ({})),
    play: jest.fn(async () => ({ parse:0, urls:[
      '代理', 'http://127.0.0.1:9978/proxy?do=js&url=original',
      '直连', 'https://media.test/stream.m3u8',
    ] })),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{ roads, roadIndex:0, episodeIndex:0 } }))
    .resolves.toMatchObject({ url:'https://media.test/stream.m3u8' });
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{ roads, roadIndex:0, episodeIndex:0, candidateIndex:0 } }))
    .rejects.toMatchObject({ code:'proxyUnavailable' });
});

it('executes a rule proxy redirect and hands its public media destination to the player', async () => {
  const source = {
    search:jest.fn(async () => ({})), detail:jest.fn(async () => ({})),
    play:jest.fn(async () => ({ parse:0, url:'http://127.0.0.1:9978/proxy?do=js&url=https%3A%2F%2Fvideo.test%2Fa%3Fx%3D1%26y%3D2&_type=m3u8',
      header:{ 'User-Agent':'RuleAgent', Cookie:'private=1' } })),
    proxy:jest.fn(async () => [302, 'text/plain', '', { Location:'https://cdn.test/video.m3u8' }]),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  const result = await engine.resolveVideo(scriptRule, 'opaque', { offset:12, scriptSelection:{roads,roadIndex:0,episodeIndex:0} });
  expect(source.proxy).toHaveBeenCalledWith({ do:'js', url:'https://video.test/a?x=1&y=2', _type:'m3u8' });
  expect(result).toEqual({ url:'https://cdn.test/video.m3u8', headers:{'User-Agent':'RuleAgent'}, offset:12, type:'online' });
});

it('falls through to a direct candidate when the proxy returns a playlist requiring a local server', async () => {
  const source = {
    search:jest.fn(async () => ({})), detail:jest.fn(async () => ({})),
    play:jest.fn(async () => ({ parse:0, urls:['proxy','http://127.0.0.1:9978/proxy?do=js&url=x','direct','https://cdn.test/a.m3u8'] })),
    proxy:jest.fn(async () => [200, 'application/vnd.apple.mpegurl', '#EXTM3U\npart.ts']),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0} }))
    .resolves.toMatchObject({url:'https://cdn.test/a.m3u8'});
  expect(source.proxy).not.toHaveBeenCalled();
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0,candidateIndex:0} }))
    .rejects.toMatchObject({code:'proxyUnavailable'});
  expect(source.proxy).toHaveBeenCalledTimes(1);
});

it('skips an invalid default candidate but keeps an explicitly selected candidate exact', async () => {
  const source = {
    search:jest.fn(async () => ({})), detail:jest.fn(async () => ({})),
    play:jest.fn(async () => ({ parse:0, urls:['invalid','javascript:alert(1)','direct','https://cdn.test/a.m3u8'] })),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0} }))
    .resolves.toMatchObject({url:'https://cdn.test/a.m3u8'});
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0,candidateIndex:0} }))
    .rejects.toMatchObject({code:'invalidUrl'});
});

it('tries an available proxy redirect when the direct candidate has an invalid URL', async () => {
  const source = {
    search:jest.fn(async () => ({})), detail:jest.fn(async () => ({})),
    play:jest.fn(async () => ({ parse:0, urls:['proxy','http://127.0.0.1:9978/proxy?do=js&url=x','invalid','javascript:bad'] })),
    proxy:jest.fn(async () => [302,'text/plain','',{Location:'https://cdn.test/a.m3u8'}]),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0} }))
    .resolves.toMatchObject({url:'https://cdn.test/a.m3u8'});
  expect(source.proxy).toHaveBeenCalledTimes(1);
});

it('retains candidate indexes when a source leaves one URL blank', async () => {
  const source = {
    search:jest.fn(async () => ({})), detail:jest.fn(async () => ({})),
    play:jest.fn(async () => ({ parse:0, urls:['empty','','direct','https://cdn.test/a.m3u8'] })),
  };
  const engine = new RuleEngine(undefined, undefined, undefined, undefined,
    async () => new DrpySourceDriver(scriptRule.name, source));
  const roads = [{ name:'A', playFlag:'flag', data:['opaque'], identifier:['1'] }];
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0} }))
    .resolves.toMatchObject({url:'https://cdn.test/a.m3u8'});
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0,candidateIndex:0} }))
    .rejects.toMatchObject({code:'invalidUrl'});
  await expect(engine.resolveVideo(scriptRule, 'opaque', { scriptSelection:{roads,roadIndex:0,episodeIndex:0,candidateIndex:1} }))
    .resolves.toMatchObject({url:'https://cdn.test/a.m3u8'});
});
