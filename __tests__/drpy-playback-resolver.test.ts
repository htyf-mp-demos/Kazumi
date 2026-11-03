import { resolveDrpyPlayback, DrpyPlaybackError } from '@/collector/script/drpy-playback-resolver';
import type { DrpyPlayPlan } from '@/collector/script/drpy-result-adapter';

const plan = (options: Partial<DrpyPlayPlan> = {}): DrpyPlayPlan => ({
  parse: 0, jx: 0, candidates:[{name:'HD',url:'https://media.example/a.m3u8'}], headers:{Referer:'https://media.example/', 'User-Agent':'fixture'}, ...options,
});

it('returns the explicitly selected direct video with the rule headers and offset', async () => {
  const result = await resolveDrpyPlayback(plan({candidates:[{name:'one',url:'https://media.example/one.mp4'},{name:'two',url:'https://media.example/two.m3u8'}]}), 1, {offset:12});
  expect(result).toEqual({url:'https://media.example/two.m3u8',headers:{Referer:'https://media.example/', 'User-Agent':'fixture'},offset:12,type:'online'});
});

it('uses the page resolver and does not replay page credentials across origins', async () => {
  const resolvePage = jest.fn(async () => ({url:'https://cdn.example/a.m3u8',headers:{'X-Media':'yes'},offset:0,type:'online' as const}));
  const input = plan({parse:1,headers:{Authorization:'Bearer fixture',Cookie:'session=fixture',Referer:'https://page.example/', 'User-Agent':'ua'},candidates:[{name:'page',url:'https://page.example/watch'}]});
  const result = await resolveDrpyPlayback(input, 0, {offset:19,resolvePage});
  expect(resolvePage).toHaveBeenCalledWith('https://page.example/watch', expect.objectContaining({headers:input.headers,offset:19}));
  expect(result).toEqual({url:'https://cdn.example/a.m3u8',headers:{'X-Media':'yes',Referer:'https://page.example/','User-Agent':'ua'},offset:19,type:'online'});
});

it('retains explicitly scoped credentials when the resolved media is same origin', async () => {
  const resolvePage = jest.fn(async () => ({url:'https://page.example/a.mp4',headers:{},offset:0,type:'online' as const}));
  const result = await resolveDrpyPlayback(plan({parse:1,headers:{Authorization:'token'},candidates:[{name:'p',url:'https://page.example/watch'}]}), 0, {resolvePage});
  expect(result.headers).toEqual({Authorization:'token'});
});

it('requires explicit routing for the drpy local proxy and external parser', async () => {
  const local = plan({candidates:[{name:'proxy',url:'http://127.0.0.1:9978/proxy?do=js&url=x'}]});
  await expect(resolveDrpyPlayback(local,0,{})).rejects.toMatchObject({code:'proxyUnavailable'});
  const external = plan({jx:1});
  await expect(resolveDrpyPlayback(external,0,{})).rejects.toMatchObject({code:'externalParserUnavailable'});
  const resolveProxy = jest.fn(async () => ({url:'http://127.0.0.1:1234/media.m3u8',offset:0,type:'online' as const}));
  await expect(resolveDrpyPlayback(local,0,{resolveProxy})).resolves.toMatchObject({url:'http://127.0.0.1:1234/media.m3u8'});
  expect(resolveProxy).toHaveBeenCalledTimes(1);
});

it('does not treat novel, picture, or music payloads as video URLs', async () => {
  for (const url of ['novel://{}','pics://[]','music://https://media.example/a.mp3']) {
    await expect(resolveDrpyPlayback(plan({candidates:[{name:'x',url}]}),0,{})).rejects.toMatchObject({code:'unsupportedContent'});
  }
});

it('validates selected addresses and propagates cancellation', async () => {
  await expect(resolveDrpyPlayback(plan(),2,{})).rejects.toBeInstanceOf(DrpyPlaybackError);
  await expect(resolveDrpyPlayback(plan({candidates:[{name:'bad',url:'javascript:alert(1)'}]}),0,{})).rejects.toMatchObject({code:'invalidUrl'});
  const signal = new AbortController(); signal.abort(Error('cancelled'));
  await expect(resolveDrpyPlayback(plan(),0,{signal:signal.signal})).rejects.toThrow('cancelled');
});

it('cancels a pending page resolution and ignores its late completion', async () => {
  const controller = new AbortController();
  let finish!: (value: {url:string;offset:number;type:'online'}) => void;
  const resolvePage = jest.fn(() => new Promise<{url:string;offset:number;type:'online'}>(resolve => { finish = resolve; }));
  const pending = resolveDrpyPlayback(plan({parse:1}),0,{signal:controller.signal,resolvePage});
  pending.catch(() => {});
  controller.abort(Error('cancelled'));
  await expect(pending).rejects.toThrow('cancelled');
  finish({url:'https://media.example/late.m3u8',offset:0,type:'online'});
  expect(resolvePage.mock.calls).toHaveLength(1);
});

it('allows an explicitly recognized custom proxy and external parser to resolve selected candidates', async () => {
  const proxy = plan({candidates:[{name:'proxy',url:'https://proxy.example/custom'}]});
  const resolveProxy = jest.fn(async () => ({url:'https://media.example/video.mp4',offset:0,type:'online' as const}));
  const isProxyUrl = (url:string) => url === 'https://proxy.example/custom';
  await expect(resolveDrpyPlayback(proxy,0,{isProxyUrl,resolveProxy})).resolves.toMatchObject({url:'https://media.example/video.mp4'});
  const resolveExternal = jest.fn(async () => ({url:'https://media.example/parsed.mp4',offset:0,type:'online' as const}));
  await expect(resolveDrpyPlayback(plan({jx:1}),0,{resolveExternal})).resolves.toMatchObject({url:'https://media.example/parsed.mp4'});
  expect(resolveProxy).toHaveBeenCalledTimes(1);
  expect(resolveExternal).toHaveBeenCalledTimes(1);
});
