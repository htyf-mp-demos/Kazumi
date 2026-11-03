import { createScriptRuntime } from '@/collector/script/script-runtime';
import { createRuleEngine } from '@/collector/engine/rule-engine';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';

const rule = { ...createEmptyPluginRule(), name:'脚本', baseUrl:'https://site.test', scriptSource:{ format:'drpy3' as const, code:'source-1' } };

it('continues another episode after cancelling the active call for the same script', async () => {
  const started: string[] = [];
  const open = jest.fn(async () => {
    let worker!: ScriptWorkerSession;
    worker = new ScriptWorkerSession({
      send: script => {
        const request = JSON.parse(script.slice('window.__kazumiWorkerRequest('.length, -8));
        const id = request.args[1] as string;
        started.push(id);
        if (id === 'second') Promise.resolve().then(() => worker.receive(JSON.stringify({
          type:'result',id:request.id,ok:true,value:{parse:0,url:'https://cdn.test/second.mp4'},
        })));
      },
      terminate:jest.fn(),
    }, 10000);
    worker.receive('{"type":"ready"}');
    return {
      get closed() { return worker.isClosed; },
      call:(method:string,args:unknown[],signal?:AbortSignal) => worker.call(method,args,signal),
      dispose:() => worker.dispose(),
    };
  });
  const runtime = createScriptRuntime(open), driver = await runtime.driver(rule);
  const roads = [{name:'line',playFlag:'line',data:['first','second'],identifier:['1','2']}];
  const firstControl = new AbortController(), secondControl = new AbortController();
  const first = driver.play(roads,0,0,firstControl.signal);
  first.catch(() => {});
  const second = driver.play(roads,0,1,secondControl.signal);
  second.catch(() => {});
  for (let i=0; i<15 && !started.length; i++) await Promise.resolve();
  expect(started).toEqual(['first']);
  firstControl.abort();
  await expect(first).rejects.toThrow();
  await expect(second).resolves.toMatchObject({candidates:[{url:'https://cdn.test/second.mp4'}]});
  expect(started).toEqual(['first','second']);
  expect(open).toHaveBeenCalledTimes(2);
  runtime.dispose();
});

it('cancelling a waiting episode does not let later work overtake the active episode', async () => {
  const started:string[] = [];
  let worker!: ScriptWorkerSession, firstId = 0;
  const open = jest.fn(async () => {
    worker = new ScriptWorkerSession({
      send: script => {
        const request = JSON.parse(script.slice('window.__kazumiWorkerRequest('.length, -8));
        const id = request.args[1] as string;
        started.push(id);
        if (id === 'first') firstId = request.id;
        else Promise.resolve().then(() => worker.receive(JSON.stringify({
          type:'result',id:request.id,ok:true,value:{parse:0,url:`https://cdn.test/${id}.mp4`},
        })));
      }, terminate:jest.fn(),
    },10000);
    worker.receive('{"type":"ready"}');
    return {get closed() {return worker.isClosed;},
      call:(method:string,args:unknown[],signal?:AbortSignal) => worker.call(method,args,signal),
      dispose:() => worker.dispose()};
  });
  const runtime = createScriptRuntime(open), driver = await runtime.driver(rule);
  const roads = [{name:'line',playFlag:'line',data:['first','second','third'],identifier:['1','2','3']}];
  const first = driver.play(roads,0,0), control = new AbortController();
  const second = driver.play(roads,0,1,control.signal);
  second.catch(() => {});
  for (let i=0;i<15 && !firstId;i++) await Promise.resolve();
  control.abort();
  await expect(second).rejects.toThrow();
  const third = driver.play(roads,0,2);
  for (let i=0;i<15;i++) await Promise.resolve();
  expect(started).toEqual(['first']);
  worker.receive(JSON.stringify({type:'result',id:firstId,ok:true,value:{parse:0,url:'https://cdn.test/first.mp4'}}));
  await expect(first).resolves.toMatchObject({candidates:[{url:'https://cdn.test/first.mp4'}]});
  await expect(third).resolves.toMatchObject({candidates:[{url:'https://cdn.test/third.mp4'}]});
  expect(started).toEqual(['first','third']);
  expect(open).toHaveBeenCalledTimes(1);
  runtime.dispose();
});

it('runs different rules independently while another rule is busy', async () => {
  const started:string[] = [], finish = new Map<string, (value:unknown) => void>();
  const runtime = createScriptRuntime(async source => ({
    closed:false, dispose:jest.fn(),
    call:() => new Promise(resolve => {started.push(source.name); finish.set(source.name,resolve);}),
  }));
  const first = await runtime.driver(rule), second = await runtime.driver({...rule,name:'另一规则'});
  const one = first.search('x'), two = second.search('x');
  for (let i=0;i<20 && started.length<2;i++) await Promise.resolve();
  expect(started).toEqual(['脚本','另一规则']);
  finish.get('脚本')!({list:[{vod_id:'1',vod_name:'first'}]});
  finish.get('另一规则')!({list:[{vod_id:'2',vod_name:'second'}]});
  await expect(one).resolves.toMatchObject({data:[{src:'1'}]});
  await expect(two).resolves.toMatchObject({data:[{src:'2'}]});
  runtime.dispose();
});

it('retains a rule session for its queued work when another rule is waiting for capacity', async () => {
  const started:string[] = [], finish = new Map<string,(value:unknown) => void>();
  const open = jest.fn(async source => {
    let closed = false;
    return {get closed() {return closed;},dispose:() => {closed=true;},
      call:(_method:string,args:unknown[]) => new Promise(resolve => {
        const id = `${source.name}:${String(args[0])}`;
        started.push(id); finish.set(id,resolve);
      })};
  });
  const runtime = createScriptRuntime(open,1);
  const first = await runtime.driver(rule), other = await runtime.driver({...rule,name:'另一规则'});
  const a = first.search('one'), b = first.search('two');
  for(let i=0;i<20 && !started.length;i++) await Promise.resolve();
  const c = other.search('three');
  for(let i=0;i<10;i++) await Promise.resolve();
  finish.get('脚本:one')!({list:[{vod_id:'1',vod_name:'one'}]});
  await a;
  for(let i=0;i<30 && !started.includes('脚本:two');i++) await Promise.resolve();
  expect(started).toEqual(['脚本:one','脚本:two']);
  expect(open).toHaveBeenCalledTimes(1);
  finish.get('脚本:two')!({list:[{vod_id:'2',vod_name:'two'}]});
  await b;
  for(let i=0;i<30 && !started.includes('另一规则:three');i++) await Promise.resolve();
  expect(started).toContain('另一规则:three');
  finish.get('另一规则:three')!({list:[{vod_id:'3',vod_name:'three'}]});
  await c;
  expect(open).toHaveBeenCalledTimes(2);
  runtime.dispose();
});
it('routes proxy calls through the same pooled rule session and carries cancellation', async () => {
  const session = {
    closed:false, dispose:jest.fn(),
    call:jest.fn(async (_method:string, _args:unknown[], _signal?:AbortSignal):Promise<unknown> =>
      [302, 'text/plain', '', { Location:'https://cdn.test/v.mp4' }]),
  };
  const runtime = createScriptRuntime(async () => session);
  const driver = await runtime.driver(rule);
  const control = new AbortController();
  await expect(driver.proxy({url:'https://source.test/v'}, control.signal)).resolves.toEqual([302, 'text/plain', '', { Location:'https://cdn.test/v.mp4' }]);
  expect(session.call).toHaveBeenCalledWith('proxy', [{url:'https://source.test/v'}], control.signal);
  runtime.dispose();
});

it('does not reuse an asset-bearing session when the rule source URL changes', async () => {
  const first = fakeSession(), second = fakeSession();
  const open = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const runtime = createScriptRuntime(open);
  const a = {...rule,scriptSource:{...rule.scriptSource,sourceUrl:'https://a.test/rule.js'}};
  const b = {...rule,scriptSource:{...rule.scriptSource,sourceUrl:'https://b.test/rule.js'}};
  await (await runtime.driver(a)).search('x');
  await (await runtime.driver(b)).search('x');
  expect(open).toHaveBeenCalledTimes(2);
  expect(open.mock.calls[0][0].sourceUrl).toBe('https://a.test/rule.js');
  expect(open.mock.calls[1][0].sourceUrl).toBe('https://b.test/rule.js');
  runtime.dispose();
});
it('replaces a local session when a bundled dependency changes', async () => {
  const open = jest.fn().mockResolvedValueOnce(fakeSession()).mockResolvedValueOnce(fakeSession());
  const runtime = createScriptRuntime(open);
  const localBundle = {entry:'main.js',files:[{path:'main.js',base64:'e30='},{path:'dep.js',base64:'MQ=='}]};
  const first = {...rule,scriptSource:{...rule.scriptSource,localBundle}};
  const second = {...rule,scriptSource:{...rule.scriptSource,localBundle:{...localBundle,files:[localBundle.files[0],{path:'dep.js',base64:'Mg=='}]}}};
  await (await runtime.driver(first)).search('x');
  await (await runtime.driver(second)).search('x');
  expect(open).toHaveBeenCalledTimes(2);
  expect(open.mock.calls[0][0]).toMatchObject({sourceUrl:'https://kazumi-local.invalid/main.js',localBundle});
  runtime.dispose();
});
function fakeSession() {
  let isClosed = false;
  return {
    get closed() { return isClosed; },
    dispose: jest.fn(() => { isClosed = true; }),
    call: jest.fn(async (method: string) => {
      if (method === 'search') return { list:[{ vod_id:'id$1', vod_name:'番剧' }] };
      if (method === 'detail') return { list:[{ vod_play_from:'line', vod_play_url:'第一集$ep$id' }] };
      return { parse:0, url:'https://cdn.test/video.m3u8' };
    }),
  };
}

it('reuses a rule Worker across engine search, detail and play, and replaces it when closed', async () => {
  const first = fakeSession(), replacement = fakeSession();
  const open = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(replacement);
  const runtime = createScriptRuntime(open), engine = createRuleEngine(undefined, runtime.driver);
  const result = await engine.search(rule, '番剧');
  const roads = await engine.fetchRoads(rule, result.data[0].src);
  await engine.resolveVideo(rule, roads[0].data[0], { scriptSelection:{ roads, roadIndex:0, episodeIndex:0 } });
  expect(open).toHaveBeenCalledTimes(1);
  expect(first.call.mock.calls.map(call => call[0])).toEqual(['search', 'detail', 'play']);
  first.dispose();
  await engine.search(rule, '番剧');
  expect(open).toHaveBeenCalledTimes(2);
  runtime.dispose();
  expect(replacement.dispose).toHaveBeenCalledTimes(1);
});

it('never reuses a session after the rule script changes under the same name', async () => {
  const first = fakeSession(), second = fakeSession();
  const open = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const runtime = createScriptRuntime(open), engine = createRuleEngine(undefined, runtime.driver);
  await engine.search(rule, '番剧');
  await engine.search({ ...rule, scriptSource:{ ...rule.scriptSource, code:'source-2' } }, '番剧');
  expect(open).toHaveBeenCalledTimes(2);
  expect(open.mock.calls[0][0]).toMatchObject({ name:'脚本', code:'source-1', baseUrl:'https://site.test' });
  expect(open.mock.calls[1][0]).toMatchObject({ name:'脚本', code:'source-2', baseUrl:'https://site.test' });
  runtime.dispose();
});

it('passes the operation cancellation signal to the Worker call', async () => {
  const session = fakeSession(), runtime = createScriptRuntime(async () => session);
  const engine = createRuleEngine(undefined, runtime.driver), control = new AbortController();
  await engine.search(rule, '番剧', control.signal);
  expect(session.call).toHaveBeenCalledWith('search', ['番剧', false, 1], control.signal);
  runtime.dispose();
});
