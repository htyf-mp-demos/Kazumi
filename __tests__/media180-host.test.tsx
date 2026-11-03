import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
import { VideoSourceCancelledError } from '@/collector/models/errors';
import type { VideoSource } from '@/collector/models/video-source';

const cases: {
  id: string;
  op: string;
  value: string;
}[] = require('../test-support/source-media180/extended/cases.json');
const reference: {
  id: string;
  success: boolean;
  resolved?: string[];
  error?: string;
}[] = require('../test-support/source-media180/extended/source-results.json');
let tree: Renderer.ReactTestRenderer | undefined;
let timeout: jest.SpyInstance;
let interval: jest.SpyInstance;
let clearTimeoutCall: jest.SpyInstance;
let clearIntervalCall: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  timeout = jest.spyOn(globalThis, 'setTimeout');
  interval = jest.spyOn(globalThis, 'setInterval');
  clearTimeoutCall = jest.spyOn(globalThis, 'clearTimeout');
  clearIntervalCall = jest.spyOn(globalThis, 'clearInterval');
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
function expectResolverTimersCleared() {
  timeout.mock.calls.forEach((args, index) => {
    if (args[1] === 30000) {
      expect(clearTimeoutCall).toHaveBeenCalledWith(
        timeout.mock.results[index].value,
      );
    }
  });
  interval.mock.calls.forEach((args, index) => {
    if (args[1] === 1000) {
      expect(clearIntervalCall).toHaveBeenCalledWith(
        interval.mock.results[index].value,
      );
    }
  });
}
async function createHost() {
  const ref = React.createRef<VideoSnifferHostRef>();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  return ref;
}
test.each(cases.filter(c => c.op === 'legacy'))(
  'real host follows unchanged original handler selection: $id',
  async item => {
    const expected = reference.find(r => r.id === item.id)!;
    const ref = await createHost();
    const settled = jest.fn();
    await Renderer.act(async () => {
      ref
        .current!.resolve('https://page.test/episode', {
          useLegacyParser: true,
          offset: 7,
        })
        .then(settled, () => {});
    });
    const handler = tree!.root.findByType(WebView).props.onMessage;
    const deliver = () =>
      handler({
        nativeEvent: {
          data: JSON.stringify({ type: 'legacy', payload: item.value }),
        },
      });
    await Renderer.act(async () => {
      if (expected.success) deliver();
      else expect(deliver).toThrow(expected.error);
    });
    if (expected.resolved?.length) {
      expect(settled).toHaveBeenCalledTimes(1);
      expect(settled).toHaveBeenCalledWith({
        url: expected.resolved[0],
        offset: 7,
        type: 'online',
        headers: undefined,
      });
      expect(tree!.root.findAllByType(WebView)).toHaveLength(0);
    } else {
      expect(settled).not.toHaveBeenCalled();
      await Renderer.act(async () => ref.current!.cancel());
    }
    expectResolverTimersCleared();
  },
);

test('unmount settles the pending resolver as cancelled and ignores late native callbacks', async () => {
  const ref = await createHost();
  const settled = jest.fn();
  await Renderer.act(async () => {
    ref
      .current!.resolve('https://page.test/episode', {})
      .then(settled, settled);
  });
  const old = tree!.root.findByType(WebView).props;
  await Renderer.act(async () => tree!.unmount());
  tree = undefined;
  expect(settled).toHaveBeenCalledTimes(1);
  expect(settled).toHaveBeenCalledWith(expect.any(VideoSourceCancelledError));
  old.onMessage({
    nativeEvent: {
      data: JSON.stringify({
        type: 'video',
        payload: 'https://cdn.test/a.mp4',
      }),
    },
  });
  expect(settled).toHaveBeenCalledTimes(1);
  expectResolverTimersCleared();
});

test('a retained resolver handle rejects immediately after disposal', async () => {
  const ref = await createHost();
  const handle = ref.current!;
  await Renderer.act(async () => tree!.unmount());
  tree = undefined;
  await expect(
    handle.resolve('https://page.test/episode', {}),
  ).rejects.toBeInstanceOf(VideoSourceCancelledError);
  expect(timeout.mock.calls.some(args => args[1] === 30000)).toBe(false);
  expect(interval.mock.calls.some(args => args[1] === 1000)).toBe(false);
});

test('page and subresource errors keep waiting for the parser, as the original controller does', async () => {
  const ref = await createHost();
  const settled = jest.fn();
  await Renderer.act(async () => {
    ref
      .current!.resolve('https://page.test/episode', {})
      .then(settled, settled);
  });
  const host = tree!.root.findByType(WebView).props;
  await Renderer.act(async () => {
    host.onError({ nativeEvent: { description: 'subresource failed' } });
    host.onHttpError({ nativeEvent: { statusCode: 404 } });
  });
  expect(settled).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    host.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'video',
          payload: 'https://cdn.test/a.mp4',
        }),
      },
    }),
  );
  expect(settled).toHaveBeenCalledWith(
    expect.objectContaining({ url: 'https://cdn.test/a.mp4' }),
  );
  expectResolverTimersCleared();
});

type LifecycleValue = {
  success: boolean;
  url?: string;
  offset?: number;
  type?: string;
};
const lifecycle: {
  id: string;
  values: LifecycleValue[];
}[] = require('../test-support/source-media180/lifecycle/source-results.json');
test.each(lifecycle)(
  'actual Source service outcome through the real React host: $id',
  async item => {
    const ref = await createHost();
    const handle = ref.current!;
    const project = (promise: Promise<VideoSource>) =>
      promise.then(
        value => ({ success: true, url: value.url, offset: value.offset }),
        error => {
          expect(error).toBeInstanceOf(VideoSourceCancelledError);
          return { success: false, cancelled: true };
        },
      );
    let first: ReturnType<typeof project>;
    const actual = [];
    if (item.id === 'resolve-after-dispose') {
      await Renderer.act(async () => tree!.unmount());
      tree = undefined;
      actual.push(await project(handle.resolve('https://page.test/after', {})));
    } else {
      await Renderer.act(async () => {
        first = project(handle.resolve('https://page.test/one', { offset: 7 }));
      });
      if (item.id === 'dispose-pending') {
        await Renderer.act(async () => tree!.unmount());
        tree = undefined;
        actual.push(await first!);
      } else if (item.id === 'cancel-pending') {
        await Renderer.act(async () => handle.cancel());
        actual.push(await first!);
      } else {
        let second: ReturnType<typeof project> | undefined;
        if (item.id === 'replace-pending') {
          await Renderer.act(async () => {
            second = project(
              handle.resolve('https://page.test/two', { offset: 9 }),
            );
          });
        }
        await Renderer.act(async () => {
          tree!.root.findByType(WebView).props.onMessage({
            nativeEvent: {
              data: JSON.stringify({
                type: 'video',
                payload: `https://cdn.test/${second ? 'two' : 'one'}.mp4`,
              }),
            },
          });
        });
        actual.push(await first!);
        if (second) actual.push(await second);
      }
    }
    expect(actual).toEqual(
      item.values.map(value =>
        value.success
          ? { success: true, url: value.url, offset: value.offset }
          : { success: false, cancelled: true },
      ),
    );
    expectResolverTimersCleared();
  },
);
