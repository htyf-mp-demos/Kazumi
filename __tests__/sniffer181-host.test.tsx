import React from 'react';
import Renderer from 'react-test-renderer';
import { Platform } from 'react-native';
import WebView from 'react-native-webview';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
const cases: {
  id: string;
  value: string;
}[] = require('../test-support/source-sniffer181/handler-cases.json');
const source: {
  id: string;
  resolved: string[];
}[] = require('../test-support/source-sniffer181/handler-source-results.json');
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
async function host(legacy = false) {
  const ref = React.createRef<VideoSnifferHostRef>(),
    settled = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  await Renderer.act(async () => {
    ref
      .current!.resolve('https://page.test/episode', {
        useLegacyParser: legacy,
      })
      .then(settled, () => {});
  });
  return { ref, settled, props: tree!.root.findByType(WebView).props };
}
test.each(cases)(
  'real host retains original modern callback value: $id',
  async item => {
    const view = await host();
    await Renderer.act(async () =>
      view.props.onMessage({
        nativeEvent: {
          data: JSON.stringify({ type: 'video', payload: item.value }),
        },
      }),
    );
    // Native playback cannot consume WebView-scoped blob/data URLs.
    const expected = ['modern-5', 'modern-18'].includes(item.id)
      ? []
      : source.find(r => r.id === item.id)!.resolved;
    expect(view.settled.mock.calls.map(c => c[0].url)).toEqual(expected);
    await Renderer.act(async () => view.ref.current!.cancel());
  },
);
test.each(['ios', 'android'] as const)(
  'real %s host uses document scripts and Source WebView settings',
  async platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    const interval = jest.spyOn(globalThis, 'setInterval');
    const view = await host();
    expect(view.props.injectedJavaScriptBeforeContentLoaded).toContain(
      'BlobParser',
    );
    expect(typeof view.props.injectedJavaScript).toBe('string');
    expect(
      view.props.injectedJavaScriptBeforeContentLoadedForMainFrameOnly,
    ).toBe(platform === 'android');
    expect(view.props.injectedJavaScriptForMainFrameOnly).toBe(
      platform === 'android',
    );
    expect(view.props.cacheEnabled).toBe(false);
    expect(view.props.mediaPlaybackRequiresUserAction).toBe(true);
    expect(interval.mock.calls.some(args => args[1] === 1000)).toBe(false);
    await Renderer.act(async () => view.ref.current!.cancel());
  },
);

test.each(['ios', 'android'] as const)(
  'binary HLS response reaches the %s host as a resolved video source',
  async platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    const view = await host();
    const buffer = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer;
    class FixtureResponse {
      url = 'https://cdn.test/stream';
      async text() { return ''; }
      async arrayBuffer() { return buffer; }
      clone() { return this; }
    }
    const context: any = {
      Response: FixtureResponse,
      XMLHttpRequest: class { setRequestHeader() {} open() {} },
      fetch: async () => new FixtureResponse(),
      location: { href: 'https://page.test/episode' },
      navigator: { userAgent: 'FixtureAgent' },
      document: { readyState: 'loading', addEventListener() {} },
      MutationObserver: class { observe() {} disconnect() {} },
      ReactNativeWebView: {
        postMessage: (raw: string) => view.props.onMessage({ nativeEvent: { data: raw } }),
      },
    };
    context.window = context;
    const vm = require('node:vm');
    await Renderer.act(async () => {
      vm.runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, context);
      await vm.runInNewContext('fetch("https://cdn.test/stream").then(r=>r.arrayBuffer())', context);
    });
    expect(view.settled).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://cdn.test/stream', type: 'online',
    }));
  },
);

test.each(['ios', 'android'] as const)(
  'Blob HLS response reaches the %s host as a resolved video source',
  async platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    const view = await host();
    const buffer = Uint8Array.from([35, 69, 88, 84, 77, 51, 85, 10]).buffer;
    const blob = { slice: () => ({ arrayBuffer: async () => buffer }) };
    class FixtureResponse {
      url = 'https://cdn.test/blob-stream';
      async text() { return ''; }
      async blob() { return blob; }
      clone() { return this; }
    }
    const context: any = {
      Response: FixtureResponse,
      XMLHttpRequest: class { setRequestHeader() {} open() {} },
      fetch: async () => new FixtureResponse(),
      location: { href: 'https://page.test/episode' },
      navigator: { userAgent: 'FixtureAgent' },
      document: { readyState: 'loading', addEventListener() {} },
      MutationObserver: class { observe() {} disconnect() {} },
      ReactNativeWebView: {
        postMessage: (raw: string) => view.props.onMessage({ nativeEvent: { data: raw } }),
      },
    };
    context.window = context;
    const vm = require('node:vm');
    await Renderer.act(async () => {
      vm.runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, context);
      const result = await vm.runInNewContext('fetch("https://cdn.test/blob-stream").then(r=>r.blob())', context);
      expect(result).toBe(blob);
      await Promise.resolve();
    });
    expect(view.settled).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://cdn.test/blob-stream', type: 'online',
    }));
  },
);
test.each(['https://cdn.test/a.m3u8', 'https://cdn.test/a.mp4'])(
  'navigation alone cannot confirm media: %s',
  async url => {
    const view = await host();
    let allowed;
    await Renderer.act(async () => {
      allowed = view.props.onShouldStartLoadWithRequest({ url });
    });
    expect(allowed).toBe(true);
    expect(view.settled).not.toHaveBeenCalled();
    await Renderer.act(async () => view.ref.current!.cancel());
  },
);

test.each([
  ['https://ads.example/googleads/frame', false],
  ['https://ads.example/googlesyndication.com/frame', false],
  ['https://ads.example/prestrain.html', false],
  ['https://ads.example/prestrain%2Ehtml', false],
  ['https://ads.example/adtrafficquality/frame', false],
  ['https://player.example/episode', true],
  ['https://player.example/prestrainXhtml', true],
  ['about:blank', true],
] as const)(
  'iOS navigation applies the source document blocker: %s',
  async (url, expected) => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const view = await host();
    expect(view.props.onShouldStartLoadWithRequest({ url })).toBe(expected);
    expect(view.settled).not.toHaveBeenCalled();
    await Renderer.act(async () => view.ref.current!.cancel());
  },
);

test('Android does not apply the iOS document content blocker', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const view = await host();
  expect(view.props.onShouldStartLoadWithRequest({ url: 'https://ads.example/googleads/frame' })).toBe(true);
  await Renderer.act(async () => view.ref.current!.cancel());
});
