import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import { Platform } from 'react-native';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
import type { VideoSource } from '@/collector/models/video-source';
import { buildModernOnLoadStartScript } from '@/collector/webview/sniffer-scripts';

const { runInNewContext } = require('vm');
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each(['ios', 'android'] as const)(
  '%s combines repeated XHR headers and preserves the result through media resolution',
  async platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => {
      tree = Renderer.create(<VideoSnifferHost ref={ref} />);
    });
    const engine = new RuleEngine(undefined, undefined, undefined, {
      resolve: (url, options) => ref.current!.resolve(url, options),
      cancel: () => ref.current!.cancel(),
    });
    const rule = parsePluginRule({
      name: 'xhr-headers',
      baseURL: 'https://page.test',
    });
    let result!: Promise<VideoSource>;
    await Renderer.act(async () => {
      result = engine.resolveVideo(rule, '/play');
      result.catch(() => {});
    });
    const view = tree.root.findByType(WebView).props;
    const messages: any[] = [];
    class FixtureResponse {
      async text() {
        return '';
      }
      clone() {
        return this;
      }
    }
    class FixtureXHR {
      responseText = '#EXTM3U\n#EXT-X-ENDLIST';
      responseURL = 'https://cdn.test/video.m3u8';
      status = 200;
      listeners: Array<() => void> = [];
      addEventListener(_event: string, listener: () => void) {
        this.listeners.push(listener);
      }
      open() {}
      setRequestHeader(name: string) {
        if (name === 'X-Rejected') throw new Error('invalid state');
      }
      finish() {
        this.listeners.forEach(listener => listener.call(this));
      }
    }
    const context: any = {
      URL,
      Response: FixtureResponse,
      XMLHttpRequest: FixtureXHR,
      location: { href: 'https://page.test/play' },
      navigator: { userAgent: 'FixtureAgent' },
      document: {
        baseURI: 'https://page.test/play',
        readyState: 'loading',
        addEventListener() {},
      },
      MutationObserver: class {
        observe() {}
        disconnect() {}
      },
      ReactNativeWebView: {
        postMessage: (raw: string) => messages.push(JSON.parse(raw)),
      },
    };
    context.window = context;
    runInNewContext(view.injectedJavaScriptBeforeContentLoaded, context);
    runInNewContext(
      `
      var xhr = new XMLHttpRequest();
      xhr.open('GET', 'https://cdn.test/video.m3u8');
      xhr.setRequestHeader('X-Token', ' first ');
      xhr.setRequestHeader('x-token', 'second');
      xhr.setRequestHeader('X-TOKEN', 'third');
      try { xhr.setRequestHeader('X-Rejected', 'never-sent'); } catch (e) { window.originalError = e.message; }
      xhr.setRequestHeader('Cookie', 'fabricated=1');
      xhr.finish();
    `,
      context,
    );
    const video = messages.find(message => message.type === 'video');
    expect(context.originalError).toBe('invalid state');
    expect(video.headers['X-Token']).toBe('first, second, third');
    expect(
      Object.keys(video.headers).filter(
        name => name.toLowerCase() === 'x-token',
      ),
    ).toHaveLength(1);
    expect(video.headers).not.toHaveProperty('X-Rejected');
    expect(video.headers).not.toHaveProperty('Cookie');
    await Renderer.act(async () =>
      view.onMessage({ nativeEvent: { data: JSON.stringify(video) } }),
    );
    await expect(result).resolves.toMatchObject({
      headers: { 'X-Token': 'first, second, third' },
    });
  },
);

test.each(
  (['text', 'arraybuffer', 'blob'] as const).flatMap(responseType =>
    [false, true].map(cross => [responseType, cross] as const),
  ),
)(
  'scopes Authorization on a %s XHR manifest, cross-origin=%s',
  async (responseType, cross) => {
    const messages: any[] = [];
    const bytes = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer;
    class FixtureResponse {
      async text() {
        return '';
      }
      clone() {
        return this;
      }
    }
    class FixtureXHR {
      responseType = responseType;
      responseURL = cross
        ? 'https://other.test/redirected.m3u8'
        : 'https://cdn.test/redirected.m3u8';
      response =
        responseType === 'blob'
          ? { slice: () => ({ arrayBuffer: async () => bytes }) }
          : bytes;
      status = 200;
      listeners: Array<() => void> = [];
      get responseText() {
        if (responseType !== 'text') throw Error('not text');
        return '#EXTM3U\n#EXT-X-ENDLIST';
      }
      addEventListener(_name: string, fn: () => void) {
        this.listeners.push(fn);
      }
      open() {}
      setRequestHeader() {}
      finish() {
        this.listeners.forEach(fn => fn.call(this));
      }
    }
    const context: any = {
      URL,
      Response: FixtureResponse,
      XMLHttpRequest: FixtureXHR,
      document: { baseURI: 'https://page.test/play' },
      location: { href: 'https://page.test/play' },
      navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: {
        postMessage: (raw: string) => messages.push(JSON.parse(raw)),
      },
    };
    context.window = context;
    runInNewContext(buildModernOnLoadStartScript('ios'), context);
    runInNewContext(
      "var xhr=new XMLHttpRequest();xhr.open('GET','https://cdn.test/start');xhr.setRequestHeader('Authorization','Bearer private');xhr.setRequestHeader('X-Token','public');xhr.finish();",
      context,
    );
    for (let i = 0; i < 10; i++) await Promise.resolve();
    const video = messages.find(message => message.type === 'video');
    expect(video.payload).toBe(
      cross
        ? 'https://other.test/redirected.m3u8'
        : 'https://cdn.test/redirected.m3u8',
    );
    expect(video.headers.Authorization).toBe(
      cross ? undefined : 'Bearer private',
    );
    expect(video.headers['X-Token']).toBe('public');
  },
);

test.each([false, true])(
  'fetch retains Authorization only when the final response remains same-origin: %s',
  async cross => {
    const messages: any[] = [];
    class FixtureResponse {
      url = cross ? 'https://other.test/manifest' : 'https://cdn.test/final';
      status = 200;
      headers = { get: () => 'application/vnd.apple.mpegurl' };
      async text() {
        return '';
      }
      clone() {
        return this;
      }
    }
    const context: any = {
      URL,
      Response: FixtureResponse,
      XMLHttpRequest: class {
        setRequestHeader() {}
        open() {}
      },
      fetch: async () => new FixtureResponse(),
      document: { baseURI: 'https://page.test/play' },
      location: { href: 'https://page.test/play' },
      navigator: { userAgent: 'FixtureAgent' },
      ReactNativeWebView: {
        postMessage: (raw: string) => messages.push(JSON.parse(raw)),
      },
    };
    context.window = context;
    runInNewContext(buildModernOnLoadStartScript('ios'), context);
    await runInNewContext(
      "fetch('https://cdn.test/start', {headers:{Authorization:'Bearer private','X-Token':'value'}})",
      context,
    );
    const video = messages.find(message => message.type === 'video');
    expect(video.headers.Authorization).toBe(
      cross ? undefined : 'Bearer private',
    );
    expect(video.headers['X-Token']).toBe('value');
  },
);

test('fetch combines duplicate headers and ignores headers forbidden to page scripts', async () => {
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/manifest';
    status = 200;
    headers = { get: () => 'application/vnd.apple.mpegurl' };
    async text() {
      return '';
    }
    clone() {
      return this;
    }
  }
  const context: any = {
    URL,
    Response: FixtureResponse,
    XMLHttpRequest: class {
      setRequestHeader() {}
      open() {}
    },
    fetch: async () => new FixtureResponse(),
    document: { baseURI: 'https://page.test/play' },
    location: { href: 'https://page.test/play' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: {
      postMessage: (raw: string) => messages.push(JSON.parse(raw)),
    },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript('ios'), context);
  await runInNewContext(
    `fetch('https://cdn.test/manifest', {headers:[
    ['X-Token',' one '],['x-token','two'],['Cookie','fabricated=1'],
    ['Authorization','Bearer allowed'],['Sec-Fetch-Site','forged']
  ]})`,
    context,
  );
  const video = messages.find(message => message.type === 'video');
  expect(video.headers['X-Token']).toBe('one, two');
  expect(video.headers.Authorization).toBe('Bearer allowed');
  expect(video.headers).not.toHaveProperty('Cookie');
  expect(video.headers).not.toHaveProperty('Sec-Fetch-Site');
});

test('does not let an unreadable fetch metadata getter prevent the original request', async () => {
  class FixtureResponse {
    url = 'https://cdn.test/manifest';
    status = 200;
    headers = { get: () => 'application/vnd.apple.mpegurl' };
    async text() {
      return '';
    }
    clone() {
      return this;
    }
  }
  const response = new FixtureResponse(),
    request = jest.fn(async () => response);
  const context: any = {
    URL,
    Response: FixtureResponse,
    XMLHttpRequest: class {
      setRequestHeader() {}
      open() {}
    },
    fetch: request,
    document: { baseURI: 'https://page.test/play' },
    location: { href: 'https://page.test/play' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage() {} },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript('ios'), context);
  const result = await runInNewContext(
    "fetch('https://cdn.test/manifest', {get headers(){throw Error('unavailable')}})",
    context,
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(result).toBe(response);
});

test('does not replay Authorization when the original request origin cannot be determined', async () => {
  const messages: any[] = [];
  class FixtureResponse {
    url = 'https://cdn.test/manifest';
    status = 200;
    headers = { get: () => 'application/vnd.apple.mpegurl' };
    async text() {
      return '';
    }
    clone() {
      return this;
    }
  }
  const context: any = {
    URL,
    Response: FixtureResponse,
    XMLHttpRequest: class {
      setRequestHeader() {}
      open() {}
    },
    fetch: async () => new FixtureResponse(),
    document: { baseURI: 'https://page.test/play' },
    location: { href: 'https://page.test/play' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: {
      postMessage: (raw: string) => messages.push(JSON.parse(raw)),
    },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript('ios'), context);
  await runInNewContext(
    "fetch({toString(){return 'https://cdn.test/manifest'}}, {headers:{Authorization:'Bearer private'}})",
    context,
  );
  expect(
    messages.find(message => message.type === 'video').headers,
  ).not.toHaveProperty('Authorization');
});

test('does not repeat side-effectful XHR header conversions and resets metadata on open', () => {
  const messages: any[] = [];
  class FixtureResponse {
    async text() {
      return '';
    }
    clone() {
      return this;
    }
  }
  class FixtureXHR {
    responseText = '#EXTM3U';
    responseURL = 'https://cdn.test/manifest';
    status = 200;
    listeners: Array<() => void> = [];
    addEventListener(_event: string, listener: () => void) {
      this.listeners.push(listener);
    }
    open() {}
    setRequestHeader(name: unknown, value: unknown) {
      String(name);
      String(value);
    }
    finish() {
      this.listeners.forEach(listener => listener.call(this));
    }
  }
  const context: any = {
    URL,
    Response: FixtureResponse,
    XMLHttpRequest: FixtureXHR,
    document: { baseURI: 'https://page.test/play' },
    location: { href: 'https://page.test/play' },
    navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: {
      postMessage: (raw: string) => messages.push(JSON.parse(raw)),
    },
  };
  context.window = context;
  runInNewContext(buildModernOnLoadStartScript('ios'), context);
  runInNewContext(
    `
    var conversions=0, value={toString(){conversions++;return 'object-value';}};
    var xhr=new XMLHttpRequest();xhr.open('GET','https://cdn.test/first');
    xhr.setRequestHeader('X-Object',value);xhr.setRequestHeader('X-First','one');xhr.finish();
    xhr.open('GET','https://cdn.test/second');xhr.setRequestHeader('X-Second','two');xhr.finish();
  `,
    context,
  );
  expect(context.conversions).toBe(1);
  const videos = messages.filter(message => message.type === 'video');
  expect(videos).toHaveLength(2);
  expect(videos[0].headers).toMatchObject({ 'X-First': 'one' });
  expect(videos[0].headers).not.toHaveProperty('X-Object');
  expect(videos[1].headers).toMatchObject({ 'X-Second': 'two' });
  expect(videos[1].headers).not.toHaveProperty('X-First');
});
