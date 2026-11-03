import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import { DownloadResolverHost } from '@/collector/DownloadResolverHost';
import { configureDownloadResolver, type DownloadTask } from '@/services/download-manager';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { usePluginStore } from '@/stores/plugin-store';
import { parseBangumiItem } from '@/types/bangumi';
import * as builders from '@/collector/webview/sniffer-scripts';
import * as headerUtils from '@/collector/http/headers';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';
import { createScriptRuntime } from '@/collector/script/script-runtime';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';

const { run } = require('../test-support/source-sniffer181/runtime.cjs');
jest.mock('@/services/download-manager', () => ({
  configureDownloadResolver: jest.fn(),
  pauseDownload: jest.fn(),
}));

let tree: Renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  usePluginStore.setState({ installedRules: [] });
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

test('downloads a script episode using its saved line flags and media headers', async () => {
  const rule = {
    ...parsePluginRule({name:'fixture', userAgent:'Fallback-Agent', referer:'https://fallback.test/'}),
    scriptSource:{format:'drpy3' as const,code:'fixture'},
  };
  usePluginStore.setState({installedRules:[rule]});
  const play = jest.fn(async () => ({parse:0,url:'https://cdn.test/video.mp4',header:{
    'User-Agent':'Script-Agent', Referer:'https://script.test/', 'X-Token':'fixture',
  }}));
  const driver = new DrpySourceDriver('fixture', {search:async () => ({}),detail:async () => ({}),play});
  const acquire = jest.fn(async () => driver);
  const task: DownloadTask = {
    id:'1:fixture:4',bangumi:parseBangumiItem({id:1}),pluginName:'fixture',
    episodeIndex:4,episodeName:'5',roadIndex:1,episodePageUrl:'opaque$id',
    scriptPlayFlags:['first','second'],url:'',headers:{},state:'resolving',progress:0,bytes:0,createdAt:1,
  };
  await Renderer.act(async () => { tree = Renderer.create(<DownloadResolverHost scriptDriver={acquire} />); });
  const resolve = jest.mocked(configureDownloadResolver).mock.calls[0][0]!;
  const signal = new AbortController().signal;
  const result = await resolve(task, signal);
  expect(play).toHaveBeenCalledWith('second','opaque$id',['first','second'],signal);
  expect(result).toMatchObject({
    url:'https://cdn.test/video.mp4',
    headers:{'user-agent':'Fallback-Agent',referer:'https://fallback.test/'},
    transientHeaders:{'User-Agent':'Script-Agent',Referer:'https://script.test/','X-Token':'fixture'},
  });
});

test('an old script download without line metadata fails explicitly instead of resolving the wrong episode', async () => {
  const rule = {...parsePluginRule({name:'fixture'}),scriptSource:{format:'drpy3' as const,code:'fixture'}};
  usePluginStore.setState({installedRules:[rule]});
  const acquire = jest.fn();
  const task: DownloadTask = {
    id:'1:fixture:0',bangumi:parseBangumiItem({id:1}),pluginName:'fixture',
    episodeIndex:0,episodeName:'1',episodePageUrl:'opaque',roadIndex:0,
    url:'',headers:{},state:'resolving',progress:0,bytes:0,createdAt:1,
  };
  await Renderer.act(async () => { tree = Renderer.create(<DownloadResolverHost scriptDriver={acquire} />); });
  const resolve = jest.mocked(configureDownloadResolver).mock.calls[0][0]!;
  await expect(resolve(task,new AbortController().signal)).rejects.toThrow('脚本下载缺少线路信息');
  expect(acquire).not.toHaveBeenCalled();
});

test('pausing one active script download does not fail a second waiting episode', async () => {
  const rule = {...parsePluginRule({name:'fixture'}),scriptSource:{format:'drpy3' as const,code:'fixture'}};
  usePluginStore.setState({installedRules:[rule]});
  const started:string[] = [];
  const runtime = createScriptRuntime(async () => {
    let worker!: ScriptWorkerSession;
    worker = new ScriptWorkerSession({send:script => {
      const request = JSON.parse(script.slice('window.__kazumiWorkerRequest('.length,-8));
      const episode = request.args[1] as string;
      started.push(episode);
      if (episode === 'second') Promise.resolve().then(() => worker.receive(JSON.stringify({
        type:'result',id:request.id,ok:true,value:{parse:0,url:'https://cdn.test/second.mp4'},
      })));
    },terminate:jest.fn()},10000);
    worker.receive('{"type":"ready"}');
    return {get closed() {return worker.isClosed;},
      call:(method:string,args:unknown[],signal?:AbortSignal) => worker.call(method,args,signal),
      dispose:() => worker.dispose()};
  });
  const task: DownloadTask = {
    id:'1:fixture:0',bangumi:parseBangumiItem({id:1}),pluginName:'fixture',
    episodeIndex:0,episodeName:'1',episodePageUrl:'first',roadIndex:0,scriptPlayFlags:['line'],
    url:'',headers:{},state:'resolving',progress:0,bytes:0,createdAt:1,
  };
  await Renderer.act(async () => {tree = Renderer.create(<DownloadResolverHost scriptDriver={runtime.driver} />);});
  const resolve = jest.mocked(configureDownloadResolver).mock.calls[0][0]!, control = new AbortController();
  const first = resolve(task,control.signal);
  first.catch(() => {});
  const second = resolve({...task,id:'1:fixture:1',episodePageUrl:'second',episodeIndex:1},new AbortController().signal);
  second.catch(() => {});
  for (let i=0;i<20 && !started.length;i++) await Promise.resolve();
  expect(started).toEqual(['first']);
  control.abort();
  await expect(first).rejects.toThrow();
  await expect(second).resolves.toMatchObject({url:'https://cdn.test/second.mp4'});
  expect(started).toEqual(['first','second']);
  runtime.dispose();
});

test.each([
  { useWebview: false, userAgent: '', referer: '', adBlocker: false },
  { useWebview: true, userAgent: 'Rule-Agent', referer: 'https://rule.test/', adBlocker: true },
])(
  'download resolves JavaScript and uses rule media headers: $useWebview',
  async ({ useWebview, userAgent, referer, adBlocker }) => {
    jest.spyOn(headerUtils, 'getRandomUserAgent').mockReturnValue('Selected-Agent');
    usePluginStore.setState({
      installedRules: [parsePluginRule({
        name: 'fixture', baseURL: 'https://page.test/', useWebview, userAgent, referer, adBlocker,
      })],
    });
    const task: DownloadTask = {
      id: '1:fixture:0', bangumi: parseBangumiItem({ id: 1 }),
      pluginName: 'fixture', episodeIndex: 0, episodeName: '1',
      episodePageUrl: 'https://page.test/episode', url: '', headers: {},
      state: 'resolving', progress: 0, bytes: 0, createdAt: 1,
    };
    await Renderer.act(async () => {
      tree = Renderer.create(<DownloadResolverHost />);
    });
    const resolve = jest.mocked(configureDownloadResolver).mock.calls[0][0]!;
    let outcome!: Promise<{ url?: string; headers?: Record<string, string>; transientHeaders?: Record<string, string>; adBlocker?: boolean; error?: string }>;
    await Renderer.act(async () => {
      outcome = resolve(task, new AbortController().signal).then(
        value => ({ url: value.url, headers: value.headers, transientHeaders: value.transientHeaders, adBlocker: value.adBlocker }),
        error => ({ error: String(error) }),
      );
    });
    expect(tree!.root.findAllByType(WebView)).toHaveLength(1);
    const emitted = await run({
      id: 'download-page', platform: 'ios', legacy: false, resolveUrls: true,
      steps: [
        { action: 'phase', phase: 'start' },
        { action: 'fetch', url: 'https://cdn.test/video.m3u8', body: '#EXTM3U\n#EXT-X-ENDLIST',
          headers: { Authorization: 'Bearer fixture', 'X-Playback-Key': 'fixture' } },
      ],
    }, builders);
    const message = emitted.rawBridge.find((item: { type: string }) => item.type === 'video');
    expect(message?.payload).toBe('https://cdn.test/video.m3u8');
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({
        nativeEvent: { data: JSON.stringify(message) },
      });
    });
    await expect(outcome).resolves.toEqual({
      url: 'https://cdn.test/video.m3u8',
      headers: {
        'user-agent': userAgent || 'Selected-Agent',
        ...(referer ? { referer } : {}),
      },
      transientHeaders: expect.objectContaining({ Authorization: 'Bearer fixture', 'X-Playback-Key': 'fixture' }),
      adBlocker,
    });
  },
);
