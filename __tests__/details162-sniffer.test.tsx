import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import {
  VideoSnifferHost,
  type VideoSnifferHostRef,
} from '@/collector/webview/VideoSnifferHost';
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
});
test('actual WebView log frames reach only the owning resolver, late native frames cannot write into next attempt', async () => {
  const ref = React.createRef<VideoSnifferHostRef>(),
    first = jest.fn(),
    second = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<VideoSnifferHost ref={ref} />);
  });
  let job1: Promise<unknown>, job2: Promise<unknown>;
  await Renderer.act(async () => {
    job1 = ref
      .current!.resolve('https://page.test/1', { onLog: first })
      .catch(e => e);
  });
  const old = tree.root.findByType(WebView).props;
  const message = (line: string) => ({
    nativeEvent: { data: JSON.stringify({ type: 'log', payload: line }) },
  });
  await Renderer.act(async () => old.onMessage(message('one')));
  expect(first).toHaveBeenLastCalledWith('one');
  await Renderer.act(async () => {
    job2 = ref
      .current!.resolve('https://page.test/1', { onLog: second })
      .catch(e => e);
  });
  await Renderer.act(async () => {
    old.onMessage(message('stale'));
    tree.root.findByType(WebView).props.onMessage(message('two'));
  });
  expect(first.mock.calls).toEqual([['one']]);
  expect(second.mock.calls).toEqual([['two']]);
  const current = tree.root.findByType(WebView).props;
  await Renderer.act(async () => ref.current!.cancel());
  await Renderer.act(async () => current.onMessage(message('after cancel')));
  expect(second.mock.calls).toEqual([['two']]);
  await Promise.all([job1!, job2!]);
});
