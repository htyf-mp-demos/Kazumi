import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import * as builders from '@/collector/webview/sniffer-scripts';
import type { VideoSource } from '@/collector/models/video-source';
const { run } = require('../test-support/source-sniffer181/runtime.cjs');
const { runInNewContext } = require('vm');
let tree: Renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
});
test.each(['navigator-default', 'User-Agent', 'user-agent', 'uSeR-aGeNt'])(
  'real modern script metadata cannot replace explicit playback UA: %s',
  async headerName => {
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => {
      tree = Renderer.create(<VideoSnifferHost ref={ref} />);
    });
    const engine = new RuleEngine(undefined, undefined, undefined, {
      resolve: (url, options) => ref.current!.resolve(url, options),
      cancel: () => ref.current!.cancel(),
    });
    const rule = parsePluginRule({
      name: 'ua-bridge189',
      baseURL: 'https://page.test/',
      useWebview: true,
      userAgent: 'Playback-Rule-Only',
    });
    let result: Promise<VideoSource> | undefined;
    await Renderer.act(async () => {
      result = engine.resolveVideo(rule, '/one');
      result.catch(() => {});
    });
    const emitted = await run(
      {
        id: headerName,
        platform: 'ios',
        legacy: false,
        steps: [
          { action: 'phase', phase: 'start' },
          {
            action: 'fetch',
            url: 'https://cdn.test/one.m3u8',
            body: '#EXTM3U\n#EXT-X-ENDLIST',
            headers:
              headerName === 'navigator-default'
                ? {}
                : {
                    [headerName]: 'Captured-Request-UA',
                    'X-Playback-Key': 'fixture',
                  },
          },
        ],
      },
      builders,
    );
    const message = emitted.rawBridge.find(
      (item: { type: string }) => item.type === 'video',
    );
    expect(message).toMatchObject({
      type: 'video',
      payload: 'https://cdn.test/one.m3u8',
    });
    expect(message.headers['User-Agent']).toBe(
      headerName === 'User-Agent' ? 'Captured-Request-UA' : 'FixtureAgent',
    );
    await Renderer.act(async () => {
      tree!.root
        .findByType(WebView)
        .props.onMessage({ nativeEvent: { data: JSON.stringify(message) } });
    });
    const media = await result!;
    expect(
      Object.entries(media.headers!).filter(
        ([key]) => key.toLowerCase() === 'user-agent',
      ),
    ).toEqual([['User-Agent', 'Playback-Rule-Only']]);
    if (headerName !== 'navigator-default')
      expect(media.headers!['X-Playback-Key']).toBe('fixture');
  },
);

test('legacy useWebview false still executes the playback-page JavaScript parser', async () => {
  const ref = React.createRef<VideoSnifferHostRef>();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  const engine = new RuleEngine(undefined, undefined, undefined, {
    resolve: (url, options) => ref.current!.resolve(url, options),
    cancel: () => ref.current!.cancel(),
  });
  const rule = parsePluginRule({
    name: 'javascript-page',
    baseURL: 'https://page.test/',
    useWebview: false,
  });
  let result: Promise<VideoSource> | undefined;
  await Renderer.act(async () => {
    result = engine.resolveVideo(rule, '/episode');
    result.catch(() => {});
  });
  expect(tree!.root.findByType(WebView).props.source.uri).toBe(
    'https://page.test/episode',
  );
  const emitted = await run(
    {
      id: 'legacy-flag-js-playback',
      platform: 'ios',
      legacy: false,
      steps: [
        { action: 'phase', phase: 'start' },
        {
          action: 'fetch',
          url: 'https://cdn.test/actual.m3u8',
          body: '#EXTM3U\n#EXT-X-ENDLIST',
        },
      ],
    },
    builders,
  );
  const message = emitted.rawBridge.find(
    (item: { type: string }) => item.type === 'video',
  );
  expect(message?.payload).toBe('https://cdn.test/actual.m3u8');
  await Renderer.act(async () => {
    tree!.root
      .findByType(WebView)
      .props.onMessage({ nativeEvent: { data: JSON.stringify(message) } });
  });
  await expect(result).resolves.toMatchObject({
    url: 'https://cdn.test/actual.m3u8',
  });
});

test.each(['ios', 'android'] as const)(
  'the %s sniffer resolves a redirected relative XHR manifest into a playable source',
  async platform => {
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => {
      tree = Renderer.create(<VideoSnifferHost ref={ref} />);
    });
    let result!: Promise<VideoSource>;
    await Renderer.act(async () => {
      result = ref.current!.resolve('https://page.test/episode', {});
      result.catch(() => {});
    });
    const messages: any[] = [];
    class FixtureResponse { async text() { return ''; } clone() { return this; } }
    class FixtureXHR {
      responseText = '#EXTM3U\n#EXT-X-ENDLIST';
      responseURL = 'https://cdn.test/final/playlist';
      listeners: Array<() => void> = [];
      addEventListener(_name: string, fn: () => void) { this.listeners.push(fn); }
      setRequestHeader() {}
      open() {}
      finish() { this.listeners.forEach(fn => fn.call(this)); }
    }
    const context: any = {
      URL, Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
      document: { baseURI: 'https://page.test/player/', querySelectorAll: () => [] },
      location: { href: 'https://page.test/episode' },
      navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    // Android also injects a video observer at document start.
    context.document.documentElement = {};
    context.MutationObserver = class { observe() {} };
    runInNewContext(builders.buildModernOnLoadStartScript(platform), context);
    runInNewContext('var xhr=new XMLHttpRequest();xhr.open("GET","playlist");xhr.finish();', context);
    const message = messages.find(item => item.type === 'video');
    expect(message.payload).toBe('https://cdn.test/final/playlist');
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({
        nativeEvent: { data: JSON.stringify(message) },
      });
    });
    await expect(result).resolves.toMatchObject({ url: 'https://cdn.test/final/playlist' });
  },
);

test.each(['ios', 'android'] as const)(
  'the %s sniffer delivers a streamed HLS manifest to the resolver',
  async platform => {
    const { ReadableStream } = require('node:stream/web');
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => { tree = Renderer.create(<VideoSnifferHost ref={ref} />); });
    let result!: Promise<VideoSource>;
    await Renderer.act(async () => {
      result = ref.current!.resolve('https://page.test/episode', {});
      result.catch(() => {});
    });
    class FixtureResponse {
      url = 'https://cdn.test/stream';
      private stream = new ReadableStream({
        start(controller: any) {
          controller.enqueue(Uint8Array.from([35, 69, 88]));
          controller.enqueue(Uint8Array.from([84, 77, 51, 85]));
          controller.close();
        },
      });
      get body() { return this.stream; }
      async text() { return ''; }
      clone() { return this; }
    }
    const messages: any[] = [], context: any = {
      URL, Response: FixtureResponse, XMLHttpRequest: class { setRequestHeader() {} open() {} },
      document: { baseURI: 'https://page.test/', documentElement: {}, querySelectorAll: () => [] },
      MutationObserver: class { observe() {} },
      location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    runInNewContext(builders.buildModernOnLoadStartScript(platform), context);
    const reader = new context.Response().body.getReader();
    await reader.read();
    await reader.read();
    const message = messages.find(item => item.type === 'video');
    expect(message.payload).toBe('https://cdn.test/stream');
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({
        nativeEvent: { data: JSON.stringify(message) },
      });
    });
    await expect(result).resolves.toMatchObject({ url: 'https://cdn.test/stream' });
  },
);


test.each(['ios', 'android'] as const)(
  'the %s script ignores a transient HLS URL and waits for the network source',
  async platform => {
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => { tree = Renderer.create(<VideoSnifferHost ref={ref} />); });
    const settled = jest.fn();
    await Renderer.act(async () => {
      ref.current!.resolve('https://page.test/episode', {}).then(settled, settled);
    });
    const emitted = await run({
      id: 'transient-before-network', platform, legacy: false,
      steps: [
        { action: 'phase', phase: 'start' },
        { action: 'fetch', url: 'blob:https://page.test/temporary', body: '#EXTM3U\n#EXT-X-ENDLIST' },
        { action: 'fetch', url: 'https://cdn.test/actual.m3u8', body: '#EXTM3U\n#EXT-X-ENDLIST' },
      ],
    }, builders);
    const messages = emitted.rawBridge.filter((item: { type: string }) => item.type === 'video');
    expect(messages.map((message: { payload: string }) => message.payload)).toEqual([
      'blob:https://page.test/temporary', 'https://cdn.test/actual.m3u8',
    ]);
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({ nativeEvent: { data: JSON.stringify(messages[0]) } });
    });
    expect(settled).not.toHaveBeenCalled();
    expect(tree!.root.findAllByType(WebView)).toHaveLength(1);
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({ nativeEvent: { data: JSON.stringify(messages[1]) } });
    });
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://cdn.test/actual.m3u8' }));
  },
);

test.each(['ios', 'android'] as const)(
  'reused %s XHR resolves the current manifest when responseURL is unavailable',
  async platform => {
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => { tree = Renderer.create(<VideoSnifferHost ref={ref} />); });
    let result!: Promise<VideoSource>;
    await Renderer.act(async () => {
      result = ref.current!.resolve('https://page.test/episode', {});
      result.catch(() => {});
    });
    const messages: any[] = [];
    class FixtureResponse { async text() { return ''; } clone() { return this; } }
    class FixtureXHR {
      responseText = '';
      responseURL = '';
      listeners: Array<() => void> = [];
      addEventListener(_name: string, fn: () => void) { this.listeners.push(fn); }
      setRequestHeader() {}
      open() {}
      finish() { this.listeners.forEach(fn => fn.call(this)); }
    }
    const context: any = {
      URL, Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
      document: { baseURI: 'https://page.test/player/', documentElement: {}, querySelectorAll: () => [] },
      location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'FixtureAgent' },
      MutationObserver: class { observe() {} },
      ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    };
    context.window = context;
    runInNewContext(builders.buildModernOnLoadStartScript(platform), context);
    runInNewContext(`
      var xhr=new XMLHttpRequest();
      xhr.open('GET','old.json');xhr.responseText='{}';xhr.finish();
      xhr.open('GET','episode.m3u8');xhr.responseText='#EXTM3U\\n#EXT-X-ENDLIST';xhr.finish();
    `, context);
    const videos = messages.filter(item => item.type === 'video');
    expect(videos.map(message => message.payload)).toEqual(['https://page.test/player/episode.m3u8']);
    await Renderer.act(async () => {
      tree!.root.findByType(WebView).props.onMessage({ nativeEvent: { data: JSON.stringify(videos[0]) } });
    });
    await expect(result).resolves.toMatchObject({ url: 'https://page.test/player/episode.m3u8' });
    expect(context.xhr.listeners).toHaveLength(2);
  },
);

test.each(
  (['ios', 'android'] as const).flatMap(platform =>
    (['text', 'arraybuffer', 'blob'] as const).flatMap(responseType =>
      [false, true].map(redirected => [platform, responseType, redirected] as const))),
)(
  'the %s XHR uses its request-time base for %s manifests, redirected=%s',
  async (platform, responseType, redirected) => {
      const expected = redirected ? 'https://cdn.test/final.m3u8' : 'https://page.test/original/manifest.m3u8';
      const ref = React.createRef<VideoSnifferHostRef>();
      await Renderer.act(async () => { tree = Renderer.create(<VideoSnifferHost ref={ref} />); });
      let result!: Promise<VideoSource>;
      await Renderer.act(async () => {
        result = ref.current!.resolve('https://page.test/episode', {});
        result.catch(() => {});
      });
      const messages: any[] = [];
      const bytes = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer;
      class FixtureResponse { async text() { return ''; } clone() { return this; } }
      class FixtureXHR {
        responseType = responseType;
        responseURL = redirected ? 'https://cdn.test/final.m3u8' : '';
        response = responseType === 'blob' ? { slice: () => ({ arrayBuffer: async () => bytes }) } : bytes;
        listeners: Array<() => void> = [];
        get responseText() {
          if (this.responseType !== 'text') throw new Error('not text');
          return '#EXTM3U\n#EXT-X-ENDLIST';
        }
        addEventListener(_name: string, fn: () => void) { this.listeners.push(fn); }
        setRequestHeader() {}
        open() {}
        finish() { this.listeners.forEach(fn => fn.call(this)); }
      }
      const context: any = {
        URL, Response: FixtureResponse, XMLHttpRequest: FixtureXHR,
        document: { baseURI: 'https://page.test/original/', documentElement: {}, querySelectorAll: () => [] },
        location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'FixtureAgent' },
        MutationObserver: class { observe() {} },
        ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
      };
      context.window = context;
      runInNewContext(builders.buildModernOnLoadStartScript(platform), context);
      runInNewContext("var xhr=new XMLHttpRequest();xhr.open('GET','manifest.m3u8');document.baseURI='https://page.test/changed/';xhr.finish();", context);
      await new Promise(resolve => setTimeout(resolve, 0));
      const videos = messages.filter(item => item.type === 'video');
      expect(videos.map(message => message.payload)).toEqual([expected]);
      await Renderer.act(async () => {
        tree!.root.findByType(WebView).props.onMessage({ nativeEvent: { data: JSON.stringify(videos[0]) } });
      });
      await expect(result).resolves.toMatchObject({ url: expected });
  },
);
