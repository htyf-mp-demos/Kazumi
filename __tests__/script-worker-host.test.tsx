import React from 'react';
import Renderer from 'react-test-renderer';
import WebView from 'react-native-webview';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import type { ScriptWorkerSession } from '@/collector/script/script-worker-session';

const mockInject = jest.fn();
jest.mock('react-native-webview', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ReactModule.forwardRef((props: any, ref: any) => {
      ReactModule.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return ReactModule.createElement(View, props);
    }),
  };
});

let tree: Renderer.ReactTestRenderer;
afterEach(async () => {
  if (tree) await Renderer.act(async () => tree.unmount());
  jest.clearAllMocks();
});

it('connects the session to the worker page and terminates on disposal', async () => {
  const ref = React.createRef<ScriptWorkerSession>();
  await Renderer.act(async () => { tree = Renderer.create(<ScriptWorkerHost ref={ref} />); });
  let request!: Promise<unknown>;
  await Renderer.act(async () => { request = ref.current!.load('export default {}'); });
  const page = tree.root.findByType(WebView).props;
  expect(page.onShouldStartLoadWithRequest({ url: 'about:blank' })).toBe(true);
  expect(page.onShouldStartLoadWithRequest({ url: 'https://example.test' })).toBe(false);
  expect(page.allowFileAccess).toBe(false);
  expect(mockInject).not.toHaveBeenCalled();
  await Renderer.act(async () => page.onMessage({ nativeEvent: { data: '{"type":"ready"}' } }));
  expect(mockInject.mock.calls[0][0]).toContain('window.__kazumiWorkerRequest');
  await Renderer.act(async () => page.onMessage({ nativeEvent: { data: '{"type":"result","id":1,"ok":true,"value":null}' } }));
  await expect(request).resolves.toBeNull();
  await Renderer.act(async () => ref.current!.dispose());
  expect(mockInject.mock.calls.at(-1)?.[0]).toContain('__kazumiWorkerTerminate');
});

it('rejects pending requests after a native WebView error', async () => {
  const ref = React.createRef<ScriptWorkerSession>();
  await Renderer.act(async () => { tree = Renderer.create(<ScriptWorkerHost ref={ref} />); });
  const request = ref.current!.load('export default {}');
  request.catch(() => {});
  await Renderer.act(async () => tree.root.findByType(WebView).props.onError({}));
  await expect(request).rejects.toThrow();
});

it('allows a longer timeout for sources with multi-request initialization', async () => {
  jest.useFakeTimers();
  try {
    const ref = React.createRef<ScriptWorkerSession>();
    await Renderer.act(async () => { tree = Renderer.create(<ScriptWorkerHost ref={ref} timeoutMs={30000} />); });
    const request = ref.current!.load('export default {}');
    request.catch(() => {});
    await Renderer.act(async () => { jest.advanceTimersByTime(10000); });
    expect(mockInject).not.toHaveBeenCalled();
    await Renderer.act(async () => { jest.advanceTimersByTime(20000); });
    await expect(request).rejects.toThrow(/超时/);
  } finally { jest.useRealTimers(); }
});

it('keeps the worker session usable across React strict-mode effect replay', async () => {
  const ref = React.createRef<ScriptWorkerSession>();
  await Renderer.act(async () => { tree = Renderer.create(<React.StrictMode><ScriptWorkerHost ref={ref} /></React.StrictMode>); });
  const pending = ref.current!.load('export default {}');
  await Renderer.act(async () => tree.root.findByType(WebView).props.onMessage({ nativeEvent: { data:'{"type":"ready"}' } }));
  await Renderer.act(async () => tree.root.findByType(WebView).props.onMessage({ nativeEvent: { data:'{"type":"result","id":1,"ok":true,"value":null}' } }));
  await expect(pending).resolves.toBeNull();
});
