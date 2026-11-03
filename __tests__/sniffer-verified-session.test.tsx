import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import { CookieStore } from '@/collector/http/cookie-store';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';

let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('the rule’s verified session reaches its playback page and does not follow the next rule', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    'rule-a',
    'https://page.test/verify',
    'session=a',
    'VerifiedAgent',
  );
  const ref = React.createRef<VideoSnifferHostRef>();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  const sniffer = {
    resolve: (...args: Parameters<VideoSnifferHostRef['resolve']>) =>
      ref.current!.resolve(...args),
    cancel: () => ref.current!.cancel(),
  };
  const engine = new RuleEngine(undefined, undefined, jar, sniffer);
  const firstRule = parsePluginRule({
    name: 'rule-a',
    baseURL: 'https://page.test',
    userAgent: 'MediaAgent',
  });
  let first!: ReturnType<RuleEngine['resolveVideo']>;
  await Renderer.act(async () => {
    first = engine.resolveVideo(firstRule, '/episode');
    first.catch(() => {});
  });
  let view = tree.root.findByType(WebView);
  expect(view.props.source).toEqual({
    uri: 'https://page.test/episode',
    headers: { Cookie: 'session=a' },
  });
  expect(view.props.userAgent).toBe('VerifiedAgent');
  await Renderer.act(async () =>
    view.props.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'video',
          payload: 'https://page.test/media.m3u8',
        }),
      },
    }),
  );
  await expect(first).resolves.toMatchObject({
    headers: { Cookie: 'session=a', 'User-Agent': 'MediaAgent' },
  });

  const secondRule = parsePluginRule({
    name: 'rule-b',
    baseURL: 'https://page.test',
  });
  let second!: ReturnType<RuleEngine['resolveVideo']>;
  await Renderer.act(async () => {
    second = engine.resolveVideo(secondRule, '/next');
    second.catch(() => {});
  });
  view = tree.root.findByType(WebView);
  expect(view.props.source).toEqual({ uri: 'https://page.test/next' });
  expect(view.props.userAgent).not.toBe('VerifiedAgent');
  await Renderer.act(async () =>
    view.props.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'video',
          payload: 'https://page.test/next.mp4',
        }),
      },
    }),
  );
  const result = await second;
  expect(result.headers).not.toHaveProperty('Cookie');
});

test('does not supply a rule’s verified cookie or agent to another host', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    'rule-a',
    'https://page.test',
    'session=a',
    'VerifiedAgent',
  );
  const resolve = jest.fn(
    async (
      _url: string,
      _options: Parameters<VideoSnifferHostRef['resolve']>[1],
    ) => ({
      url: 'https://other.test/video.mp4',
      type: 'online' as const,
      offset: 0,
    }),
  );
  const engine = new RuleEngine(undefined, undefined, jar, {
    resolve,
    cancel: jest.fn(),
  });
  const rule = parsePluginRule({
    name: 'rule-a',
    baseURL: 'https://page.test',
  });
  await engine.resolveVideo(rule, 'https://other.test/episode');
  expect(resolve.mock.calls[0][1]).not.toHaveProperty('pageSession');
});

test('replacing an in-flight resolve drops its session and ignores its old callbacks', async () => {
  const ref = React.createRef<VideoSnifferHostRef>();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  let old!: ReturnType<VideoSnifferHostRef['resolve']>;
  await Renderer.act(async () => {
    old = ref.current!.resolve('https://page.test/one', {
      pageSession: { cookie: 'session=a', userAgent: 'VerifiedAgent' },
    });
    old.catch(() => {});
  });
  const previous = tree.root.findByType(WebView).props;
  let next!: ReturnType<VideoSnifferHostRef['resolve']>;
  await Renderer.act(async () => {
    next = ref.current!.resolve('https://other.test/two', {});
    next.catch(() => {});
  });
  const current = tree.root.findByType(WebView).props;
  expect(current.source).toEqual({ uri: 'https://other.test/two' });
  expect(current.userAgent).not.toBe('VerifiedAgent');
  await Renderer.act(async () =>
    previous.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'video',
          payload: 'https://page.test/stale.mp4',
        }),
      },
    }),
  );
  await Renderer.act(async () =>
    current.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'video',
          payload: 'https://other.test/fresh.mp4',
        }),
      },
    }),
  );
  await expect(old).rejects.toMatchObject({
    name: 'VideoSourceCancelledError',
  });
  await expect(next).resolves.toMatchObject({
    url: 'https://other.test/fresh.mp4',
  });
});

test('rule engine ignores a caller-supplied page session when none is verified', async () => {
  const resolve = jest.fn(
    async (
      _url: string,
      _options: Parameters<VideoSnifferHostRef['resolve']>[1],
    ) => ({
      url: 'https://page.test/video.mp4',
      type: 'online' as const,
      offset: 0,
    }),
  );
  const engine = new RuleEngine(undefined, undefined, new CookieStore(), {
    resolve,
    cancel: jest.fn(),
  });
  const rule = parsePluginRule({
    name: 'rule-a',
    baseURL: 'https://page.test',
  });
  await engine.resolveVideo(rule, '/episode', {
    pageSession: { cookie: 'forged=1', userAgent: 'forged' },
  });
  expect(resolve.mock.calls[0][1]).not.toHaveProperty('pageSession');
});
