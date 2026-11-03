import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import { VideoSnifferHost, type VideoSnifferHostRef } from '@/collector/webview/VideoSnifferHost';
import * as builders from '@/collector/webview/sniffer-scripts';
const { runInNewContext } = require('node:vm');
let tree: Renderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
});

function fixture(platform: 'ios' | 'android', options: {
  url?: string; status?: number; contentType?: string; method?: string;
} = {}) {
  const messages: any[] = [];
  class Response {
    url = options.url ?? 'https://cdn.test/manifest';
    status = options.status ?? 200;
    ok = this.status >= 200 && this.status < 300;
    headers = { get: (name: string) => name.toLowerCase() === 'content-type' ? options.contentType ?? '' : null };
    text = jest.fn(async () => '#EXTM3U');
    arrayBuffer = jest.fn(async () => new ArrayBuffer(0));
    clone() { return this; }
  }
  const response = new Response();
  const nativeFetch = jest.fn(async () => response);
  const context: any = {
    URL, Response, fetch: nativeFetch,
    XMLHttpRequest: class { setRequestHeader() {} open() {} },
    document: { baseURI: 'https://page.test/', documentElement: {}, querySelectorAll: () => [] },
    MutationObserver: class { observe() {} },
    location: { href: 'https://page.test/episode' }, navigator: { userAgent: 'FixtureAgent' },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
  };
  context.window = context;
  runInNewContext(builders.buildModernOnLoadStartScript(platform), context);
  return { context, response, messages, nativeFetch, method: options.method ?? 'GET' };
}

test.each(['ios', 'android'] as const)(
  '%s page can resolve an HLS response without consuming its body',
  async platform => {
    const ref = React.createRef<VideoSnifferHostRef>();
    await Renderer.act(async () => { tree = Renderer.create(<VideoSnifferHost ref={ref} />); });
    let result!: Promise<import('@/collector/models/video-source').VideoSource>;
    await Renderer.act(async () => { result = ref.current!.resolve('https://page.test/episode', {}); result.catch(() => {}); });
    const f = fixture(platform, { contentType: 'Application/Vnd.Apple.MpegURL; charset=utf-8' });
    const response = await f.context.fetch('https://origin.test/redirect', { method: 'GET', headers: { 'X-Media-Key': 'fixture' } });
    expect(response).toBe(f.response);
    expect(f.response.text).not.toHaveBeenCalled();
    expect(f.response.arrayBuffer).not.toHaveBeenCalled();
    const messages = f.messages.filter(item => item.type === 'video');
    expect(messages).toEqual([expect.objectContaining({ payload: 'https://cdn.test/manifest', format: 'hls', headers: expect.objectContaining({ 'X-Media-Key': 'fixture' }) })]);
    await Renderer.act(async () => tree!.root.findByType(WebView).props.onMessage({ nativeEvent: { data: JSON.stringify(messages[0]) } }));
    await expect(result).resolves.toMatchObject({ url: 'https://cdn.test/manifest', format: 'hls' });
  },
);

test.each([
  { contentType: 'audio/mpegurl', status: 404 },
  { contentType: 'audio/mpegurl', status: 206 },
  { contentType: 'audio/mpegurl', method: 'POST' },
  { contentType: 'audio/mpegurl', url: 'blob:https://page.test/one' },
  { contentType: 'audio/mpegurl', url: 'https://googleads.test/ad' },
  { contentType: 'text/html' },
  { contentType: 'application/vnd.apple.mpegurl-extra' },
])('does not infer a playable manifest from an ineligible fetch response: %#', async options => {
  const f = fixture('ios', options);
  expect(await f.context.fetch('https://origin.test/request', { method: f.method })).toBe(f.response);
  expect(f.messages.filter(item => item.type === 'video')).toEqual([]);
  expect(f.response.text).not.toHaveBeenCalled();
});


test.each(['audio/mpegurl', 'audio/x-mpegurl', 'application/x-mpegurl'])(
  'recognizes an unconsumed %s HLS response', async contentType => {
    const f = fixture('ios', { contentType });
    await f.context.fetch('https://origin.test/request');
    expect(f.messages.filter(item => item.type === 'video')).toEqual([
      expect.objectContaining({ payload: 'https://cdn.test/manifest' }),
    ]);
    expect(f.response.text).not.toHaveBeenCalled();
  },
);

test('request method follows the Request object unless the init overrides it', async () => {
  const post = fixture('ios', { contentType: 'audio/mpegurl' });
  await post.context.fetch({ method: 'POST' });
  expect(post.messages.filter(item => item.type === 'video')).toEqual([]);
  const overridden = fixture('ios', { contentType: 'audio/mpegurl' });
  await overridden.context.fetch({ method: 'POST' }, { method: 'GET' });
  expect(overridden.messages.filter(item => item.type === 'video')).toHaveLength(1);
});

test('unreadable headers and fetch failures keep their original page behavior', async () => {
  const unavailable = fixture('ios', { contentType: 'audio/mpegurl' });
  unavailable.response.headers.get = () => { throw new Error('unreadable'); };
  expect(await unavailable.context.fetch('https://origin.test/request')).toBe(unavailable.response);
  expect(unavailable.messages.filter(item => item.type === 'video')).toEqual([]);
  const failing = fixture('ios', { contentType: 'audio/mpegurl' });
  const error = new Error('network unavailable');
  failing.nativeFetch.mockRejectedValueOnce(error);
  await expect(failing.context.fetch('https://origin.test/request')).rejects.toBe(error);
  expect(failing.messages.filter(item => item.type === 'video')).toEqual([]);
});

test.each([
  { initial: 'POST', changed: 'GET', expectVideo: false },
  { initial: 'GET', changed: 'POST', expectVideo: true },
])('uses the method at fetch time if RequestInit changes before its response: $initial', async ({ initial, changed, expectVideo }) => {
  const f = fixture('ios', { contentType: 'audio/mpegurl' });
  const init = { method: initial };
  const promise = f.context.fetch('https://origin.test/request', init);
  init.method = changed;
  expect(await promise).toBe(f.response);
  expect(f.messages.filter(item => item.type === 'video')).toHaveLength(expectVideo ? 1 : 0);
});
