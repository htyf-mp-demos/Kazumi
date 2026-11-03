import React from 'react';
import Renderer from 'react-test-renderer';
import { Platform } from 'react-native';
import WebView from 'react-native-webview';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import type { VideoSource } from '@/collector/models/video-source';
import type { VideoSniffer } from '@/collector/webview/video-sniffer-types';

const source: {
  platform: 'ios' | 'android';
  index: number;
  ua: string;
  uaAfterLoads: string;
}[] = require('../test-support/source-sniffer189/controller-source-results.json');
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
async function host() {
  const ref = React.createRef<VideoSnifferHostRef>();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  return ref;
}
function props() {
  return tree!.root.findByType(WebView).props;
}
function video(url: string) {
  props().onMessage({
    nativeEvent: { data: JSON.stringify({ type: 'video', payload: url }) },
  });
}

test('the confirmed provider failure video is reported as an error, not playable media', async () => {
  const ref = await host();
  let result!: Promise<VideoSource>;
  await Renderer.act(async () => {
    result = ref.current!.resolve('https://page.test/episode', {});
    result.catch(() => {});
  });
  await Renderer.act(async () => video(
    'https://kjjsaas-sh.oss-cn-shanghai.aliyuncs.com/u/3401405881/20240818-936952-fc31b16575e80a7562cdb1f81a39c6b0.mp4?cache=1',
  ));
  await expect(result).rejects.toMatchObject({ name: 'VideoSourceNotFoundError' });
  expect(tree!.root.findAllByType(WebView)).toHaveLength(0);
});

test('other videos on the same storage service remain playable', async () => {
  const ref = await host();
  let result!: Promise<VideoSource>;
  await Renderer.act(async () => {
    result = ref.current!.resolve('https://page.test/episode', {});
    result.catch(() => {});
  });
  const url = 'https://kjjsaas-sh.oss-cn-shanghai.aliyuncs.com/u/3401405881/episode.mp4';
  await Renderer.act(async () => video(url));
  await expect(result).resolves.toMatchObject({ url });
});

test.each(source)(
  '$platform controller UA choice $index survives rule changes and completed episodes',
  async item => {
    jest.replaceProperty(Platform, 'OS', item.platform);
    jest.spyOn(Math, 'random').mockReturnValue((item.index + 0.25) / 9);
    const ref = await host();
    let first: Promise<VideoSource> | undefined;
    await Renderer.act(async () => {
      first = ref.current!.resolve('https://page.test/one', {
        userAgent: 'Playback-Rule-A',
      });
      first.catch(() => {});
    });
    expect(props().userAgent).toBe(item.ua);
    await Renderer.act(async () => video('https://cdn.test/one.mp4'));
    await expect(first).resolves.toMatchObject({
      url: 'https://cdn.test/one.mp4',
    });
    jest.spyOn(Math, 'random').mockReturnValue((8 - item.index + 0.25) / 9);
    await Renderer.act(async () => {
      ref
        .current!.resolve('https://page.test/two', {
          userAgent: 'Playback-Rule-B',
        })
        .catch(() => {});
    });
    expect(props().userAgent).toBe(item.uaAfterLoads);
  },
);

test.each(['replaced', 'resolved', 'cancelled'] as const)(
  'an already queued timeout from a %s request cannot reject the next episode',
  async terminal => {
    const ref = await host();
    const timer = jest.spyOn(globalThis, 'setTimeout');
    const oldResult = jest.fn(),
      nextResult = jest.fn();
    await Renderer.act(async () => {
      ref
        .current!.resolve('https://page.test/old', { timeoutMs: 1111 })
        .then(oldResult, oldResult);
    });
    const queued = timer.mock.calls.find(c => c[1] === 1111)![0];
    if (terminal === 'resolved') {
      await Renderer.act(async () => video('https://cdn.test/old.mp4'));
    } else if (terminal === 'cancelled') {
      await Renderer.act(async () => ref.current!.cancel());
    }
    await Renderer.act(async () => {
      ref
        .current!.resolve('https://page.test/next', {
          timeoutMs: 2222,
          offset: 9,
        })
        .then(nextResult, nextResult);
    });
    // Model an expired callback already dequeued by the host before clearTimeout.
    // It is deliberately invoked after replacement, not by advancing Jest timers.
    await Renderer.act(async () => {
      if (typeof queued === 'function') queued();
    });
    expect(nextResult).not.toHaveBeenCalled();
    expect(props().source.uri).toBe('https://page.test/next');
    await Renderer.act(async () => video('https://cdn.test/next.mp4'));
    expect(nextResult.mock.calls).toEqual([
      [
        {
          url: 'https://cdn.test/next.mp4',
          offset: 9,
          type: 'online',
          headers: undefined,
        },
      ],
    ]);
    expect(oldResult).toHaveBeenCalledTimes(1);
  },
);

test('the current episode still times out at its own deadline', async () => {
  const ref = await host(),
    settled = jest.fn();
  await Renderer.act(async () => {
    ref
      .current!.resolve('https://page.test/slow', { timeoutMs: 1111 })
      .then(settled, settled);
  });
  await Renderer.act(async () => jest.advanceTimersByTime(1110));
  expect(settled).not.toHaveBeenCalled();
  await Renderer.act(async () => jest.advanceTimersByTime(1));
  expect(settled.mock.calls[0][0].name).toBe('VideoSourceTimeoutError');
  expect(tree!.root.findAllByType(WebView)).toHaveLength(0);
});

test.each([false, true])(
  'rule UA reaches media playback while WebView navigation keeps its controller UA: useWebview=%s',
  async useWebview => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.spyOn(Math, 'random').mockReturnValue(0.01);
    const ref = await host();
    const engine = new RuleEngine(undefined, undefined, undefined, {
      resolve: (url, options) => ref.current!.resolve(url, options),
      cancel: () => ref.current!.cancel(),
    });
    const rule = parsePluginRule({
      name: 'ua189',
      baseURL: 'https://page.test/',
      useWebview,
      userAgent: 'Playback-Rule-Only',
      referer: 'https://referer.test/',
    });
    let result: Promise<VideoSource> | undefined;
    await Renderer.act(async () => {
      result = engine.resolveVideo(rule, '/one');
      result.catch(() => {});
    });
    expect(props().userAgent).toBe(source[0].ua);
    await Renderer.act(async () => video('https://cdn.test/one.mp4'));
    await expect(result).resolves.toMatchObject({
      headers: {
        'User-Agent': 'Playback-Rule-Only',
        Referer: 'https://referer.test/',
      },
    });
  },
);

test.each([undefined, 'https://override.test/'])(
  'rule media Referer is not injected into playback-page navigation: %s',
  async override => {
    const ref = await host();
    const sniffer = {
      resolve: jest.fn((...args: Parameters<VideoSniffer['resolve']>) =>
        ref.current!.resolve(...args),
      ),
      cancel: () => ref.current!.cancel(),
    };
    const engine = new RuleEngine(undefined, undefined, undefined, sniffer);
    const rule = parsePluginRule({
      name: 'page-reference',
      baseURL: 'https://page.test/',
      referer: 'https://rule.test/',
    });
    let result!: Promise<VideoSource>;
    await Renderer.act(async () => {
      result = engine.resolveVideo(rule, '/one', { referer: override });
      result.catch(() => {});
    });
    expect(sniffer.resolve.mock.calls[0][1]).not.toHaveProperty('referer');
    expect(props().source).toEqual({ uri: 'https://page.test/one' });
    await Renderer.act(async () => video('https://cdn.test/one.mp4'));
    await expect(result).resolves.toMatchObject({
      headers: { Referer: override || 'https://rule.test/' },
    });
  },
);

test('a direct sniffer caller cannot add a Referer to page navigation', async () => {
  const ref = await host();
  let result!: Promise<VideoSource>;
  await Renderer.act(async () => {
    result = ref.current!.resolve('https://page.test/one', {
      referer: 'https://caller.test/',
    });
    result.catch(() => {});
  });
  expect(props().source).toEqual({ uri: 'https://page.test/one' });
  await Renderer.act(async () => video('https://cdn.test/one.mp4'));
  await expect(result).resolves.toMatchObject({ url: 'https://cdn.test/one.mp4' });
});

test('forwards page lifecycle and modern video callbacks to the request log', async () => {
  const ref = await host();
  const onLog = jest.fn();
  let result!: Promise<VideoSource>;
  await Renderer.act(async () => {
    result = ref.current!.resolve('https://page.test/one', { onLog });
    result.catch(() => {});
  });
  await Renderer.act(async () => {
    props().onLoadStart({ nativeEvent: { url: 'https://page.test/one' } });
    props().onLoadEnd({ nativeEvent: { url: 'https://page.test/one' } });
    video('invalid');
    video('https://cdn.test/one.mp4');
  });
  await result;
  expect(onLog.mock.calls.map(([line]) => line)).toEqual([
    'started loading: https://page.test/one',
    'loading completed: https://page.test/one',
    'Callback received: invalid',
    'Callback received: https://cdn.test/one.mp4',
    'Loading video source: https://cdn.test/one.mp4',
  ]);
});

test('forwards legacy filtering and decoded video logs in source order', async () => {
  const ref = await host();
  const onLog = jest.fn();
  const blocked = 'https://googleads.test/ad.mp4';
  const candidate = 'https://player.test/embed?a=https://cdn.test/a.m3u8&b=https://cdn.test/b.mp4';
  let result!: Promise<VideoSource>;
  await Renderer.act(async () => {
    result = ref.current!.resolve('https://page.test/one', { useLegacyParser: true, onLog });
    result.catch(() => {});
  });
  await Renderer.act(async () => {
    for (const payload of [blocked, candidate]) {
      props().onMessage({ nativeEvent: { data: JSON.stringify({ type: 'legacy', payload }) } });
    }
  });
  await expect(result).resolves.toMatchObject({ url: 'https://cdn.test/b.mp4' });
  expect(onLog.mock.calls.map(([line]) => line)).toEqual([
    `Callback received: ${blocked}`,
    'If there is audio but no video, please report it to the rule developer.',
    `Callback received: ${candidate}`,
    'If there is audio but no video, please report it to the rule developer.',
    `Parsing video source ${candidate}`,
    'Loading video source https://cdn.test/b.mp4',
  ]);
});

test.each(['Callback received:', 'Loading video source:'])(
  'a replacement started synchronously by %s cannot receive the old candidate',
  async trigger => {
    const ref = await host();
    const oldResult = jest.fn(), nextResult = jest.fn();
    await Renderer.act(async () => {
      ref.current!.resolve('https://page.test/old', {
        onLog: line => {
          if (line.startsWith(trigger)) {
            ref.current!.resolve('https://page.test/next', {}).then(nextResult, nextResult);
          }
        },
      }).then(oldResult, oldResult);
    });
    await Renderer.act(async () => video('https://cdn.test/old.mp4'));
    expect(oldResult.mock.calls[0][0].name).toBe('VideoSourceCancelledError');
    expect(nextResult).not.toHaveBeenCalled();
    expect(props().source.uri).toBe('https://page.test/next');
    await Renderer.act(async () => video('https://cdn.test/next.mp4'));
    expect(nextResult).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://cdn.test/next.mp4' }));
  },
);

test.each([false, true])(
  'ignores messages for the other parser mode: legacy=%s',
  async useLegacyParser => {
    const ref = await host();
    const settled = jest.fn();
    const legacy = 'https://player.test/embed?a=https://cdn.test/a.m3u8&b=https://cdn.test/b.mp4';
    await Renderer.act(async () => {
      ref.current!.resolve('https://page.test/one', { useLegacyParser })
        .then(settled, settled);
    });
    await Renderer.act(async () => {
      props().onMessage({ nativeEvent: { data: JSON.stringify(
        useLegacyParser
          ? { type: 'video', payload: 'https://cdn.test/wrong.mp4' }
          : { type: 'legacy', payload: legacy },
      ) } });
    });
    expect(settled).not.toHaveBeenCalled();
    await Renderer.act(async () => {
      props().onMessage({ nativeEvent: { data: JSON.stringify(
        useLegacyParser
          ? { type: 'legacy', payload: legacy }
          : { type: 'video', payload: 'https://cdn.test/right.mp4' },
      ) } });
    });
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({
      url: useLegacyParser ? 'https://cdn.test/b.mp4' : 'https://cdn.test/right.mp4',
    }));
  },
);


test.each(['blob:https://page.test/id', ' DATA:text/plain,http']) (
  'a transient candidate %s remains pending until the existing timeout',
  async candidate => {
    const ref = await host(), settled = jest.fn();
    await Renderer.act(async () => {
      ref.current!.resolve('https://page.test/episode', { timeoutMs: 1111 }).then(settled, settled);
    });
    await Renderer.act(async () => video(candidate));
    expect(settled).not.toHaveBeenCalled();
    await Renderer.act(async () => jest.advanceTimersByTime(1111));
    expect(settled.mock.calls[0][0].name).toBe('VideoSourceTimeoutError');
  },
);
