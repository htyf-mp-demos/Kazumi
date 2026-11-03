import React from 'react';
import Renderer from 'react-test-renderer';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { ScriptRuntimeConfig } from '@/collector/script/ScriptRuntimeHost';

const mockSessions: any[] = [];
jest.mock('@/theme/colors', () => ({ useThemeColors: () => ({}) }));
jest.mock('@/collector/DownloadResolverHost', () => ({ DownloadResolverHost: () => null }));
jest.mock('@/collector/captcha/SourceCaptchaWebViewHost', () => ({ SourceCaptchaWebViewHost: () => null }));
jest.mock('@/collector/webview', () => ({ VideoSnifferHost: () => null }));
jest.mock('@/collector/script/ScriptWorkerHost', () => {
  const ReactModule = require('react');
  return { ScriptWorkerHost: ReactModule.forwardRef((_props: unknown, ref: any) => {
    const instance = ReactModule.useRef(null as any);
    if (!instance.current) {
      let closed = false;
      instance.current = {
        get isClosed() { return closed; },
        load: jest.fn(async () => null),
        call: jest.fn(async (method: string) => method === 'search'
          ? { list:[{ vod_id:'opaque$id', vod_name:'测试' }] }
          : { list:[{ vod_play_from:'flag', vod_play_url:'第1集$episode' }] }),
        dispose: jest.fn(() => { closed = true; }),
      };
      mockSessions.push(instance.current);
    }
    ReactModule.useImperativeHandle(ref, () => instance.current, []);
    return null;
  }) };
});

const config = {
  distribution: {
    globals:'globals', core:'core',
    peer:'./drpy3-globals-capture.js ./drpy-core-lite.min.js', engine:'./drpy3-peer.js',
  },
  requestForSource: () => async () => ({ content:'' }),
} satisfies ScriptRuntimeConfig;
const rule = { ...createEmptyPluginRule(), name:'测试规则', scriptSource:{ format:'drpy3' as const, code:'fixture' } };

afterEach(() => { mockSessions.length = 0; });

it('mounts a Worker on demand, shares it across engines, and releases it on unmount', async () => {
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(<CollectorProvider scriptRuntime={config}><Consumer /></CollectorProvider>); });
  expect(mockSessions).toHaveLength(0);
  const first = getEngine(), second = getEngine();
  let search!: ReturnType<typeof first.search>;
  await Renderer.act(async () => { search = first.search(rule, '关键词'); });
  await expect(search).resolves.toMatchObject({ data:[{ src:'opaque$id', name:'测试' }] });
  let roads!: ReturnType<typeof second.fetchRoads>;
  await Renderer.act(async () => { roads = second.fetchRoads(rule, 'opaque$id'); });
  await expect(roads).resolves.toMatchObject([{ playFlag:'flag', data:['episode'] }]);
  expect(mockSessions).toHaveLength(1);
  expect(mockSessions[0].load).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
  expect(mockSessions[0].dispose).toHaveBeenCalledTimes(1);
});

it('accepts a rule after React strict-mode effect replay', async () => {
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<React.StrictMode><CollectorProvider scriptRuntime={config}><Consumer /></CollectorProvider></React.StrictMode>);
  });
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => { search = getEngine().search(rule, '关键词'); void search.catch(() => {}); });
  await expect(search).resolves.toMatchObject({ data:[{ src:'opaque$id' }] });
  await Renderer.act(async () => tree.unmount());
});

it('waits for a lazy engine download before mounting a Worker', async () => {
  let finish!: (value: typeof config.distribution) => void;
  const loading = new Promise<typeof config.distribution>(resolve => { finish = resolve; });
  const source = jest.fn(() => loading);
  const lazy = { ...config, distribution:source };
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(<CollectorProvider scriptRuntime={lazy}><Consumer /></CollectorProvider>); });
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => { search = getEngine().search(rule, '关键词'); void search.catch(() => {}); });
  expect(source).toHaveBeenCalledTimes(1);
  expect(mockSessions).toHaveLength(0);
  await Renderer.act(async () => { finish(config.distribution); });
  await expect(search).resolves.toMatchObject({ data:[{ src:'opaque$id' }] });
  expect(mockSessions).toHaveLength(1);
  await Renderer.act(async () => tree.unmount());
});

it('cancels a pending lazy engine load without mounting a late Worker', async () => {
  let finish!: (value: typeof config.distribution) => void;
  const loading = new Promise<typeof config.distribution>(resolve => { finish = resolve; });
  let signal!: AbortSignal;
  const lazy = { ...config, distribution:(value: AbortSignal) => { signal = value; return loading; } };
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(<CollectorProvider scriptRuntime={lazy}><Consumer /></CollectorProvider>); });
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => { search = getEngine().search(rule, '关键词'); void search.catch(() => {}); });
  await Renderer.act(async () => tree.unmount());
  await expect(search).rejects.toThrow();
  expect(signal.aborted).toBe(true);
  await Renderer.act(async () => { finish(config.distribution); });
  expect(mockSessions).toHaveLength(0);
});

it('loads static source dependencies through the rule network policy before creating its Worker', async () => {
  const fetchModule = jest.fn(async (_op:string, input:unknown) => {
    expect((input as {url:string}).url).toBe('https://rules.test/lib/helper.js');
    return {content:'export const helper = "dependency-fixture";',headers:{status:'HTTP 200'}};
  });
  const wired = {...config,requestForSource:() => fetchModule};
  const imported = {...rule,scriptSource:{format:'drpy3' as const,code:"import './lib/helper.js'; export default {};",sourceUrl:'https://rules.test/main.js'}};
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(<CollectorProvider scriptRuntime={wired}><Consumer /></CollectorProvider>); });
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => {search=getEngine().search(imported,'test'); void search.catch(() => {});});
  await expect(search).resolves.toMatchObject({data:[{src:'opaque$id'}]});
  expect(fetchModule).toHaveBeenCalledTimes(1);
  expect(mockSessions[0].load.mock.calls[0][0]).toContain('dependency-fixture');
  await Renderer.act(async () => tree.unmount());
});

it('runs a local bundle and its static dependency without creating a remote network client', async () => {
  const requestForSource = jest.fn(() => {throw Error('远程网络模块不可用');});
  const wired = {...config,requestForSource};
  const code = "import './helper.js'; export default {};";
  const {base64} = require('@/utils/base64');
  const local = {...rule,scriptSource:{format:'drpy3' as const,code,localBundle:{entry:'main.js',files:[
    {path:'main.js',base64:base64(code)}, {path:'helper.js',base64:base64('export const value = 1;')},
  ]}}};
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() {getEngine = useCollector().getRuleEngine; return null;}
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {tree = Renderer.create(<CollectorProvider scriptRuntime={wired}><Consumer /></CollectorProvider>);});
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => {search=getEngine().search(local,'test'); void search.catch(() => {});});
  await expect(search).resolves.toMatchObject({data:[{src:'opaque$id'}]});
  expect(mockSessions[0].load.mock.calls[0][0]).toContain('export const value = 1;');
  expect(requestForSource).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.unmount());
});

it('still reports an unavailable remote client when a remote static dependency is needed', async () => {
  const requestForSource = jest.fn(() => {throw Error('远程网络模块不可用');});
  const wired = {...config,requestForSource};
  const imported = {...rule,scriptSource:{format:'drpy3' as const,code:"import './helper.js'; export default {};",sourceUrl:'https://rules.test/main.js'}};
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() {getEngine = useCollector().getRuleEngine; return null;}
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {tree = Renderer.create(<CollectorProvider scriptRuntime={wired}><Consumer /></CollectorProvider>);});
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => {search=getEngine().search(imported,'test'); void search.catch(() => {});});
  await expect(search).rejects.toThrow(/远程网络模块不可用/);
  expect(requestForSource).toHaveBeenCalledTimes(1);
  expect(mockSessions).toHaveLength(0);
  await Renderer.act(async () => tree.unmount());
});

it('cancels dependency loading and never mounts a late Worker on unmount', async () => {
  let pendingSignal:AbortSignal | undefined;
  const fetchModule = jest.fn((_op:string, _input:unknown, signal:AbortSignal) => {
    pendingSignal = signal;
    return new Promise(() => {});
  });
  const wired = {...config,requestForSource:() => fetchModule};
  const imported = {...rule,scriptSource:{format:'drpy3' as const,code:"import './slow.js'; export default {};",sourceUrl:'https://rules.test/main.js'}};
  let getEngine!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Consumer() { getEngine = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {tree=Renderer.create(<CollectorProvider scriptRuntime={wired}><Consumer /></CollectorProvider>);});
  let search!: ReturnType<ReturnType<typeof getEngine>['search']>;
  await Renderer.act(async () => {search=getEngine().search(imported,'test'); void search.catch(() => {});});
  expect(fetchModule).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
  await expect(search).rejects.toThrow();
  expect(pendingSignal?.aborted).toBe(true);
  expect(mockSessions).toHaveLength(0);
});
