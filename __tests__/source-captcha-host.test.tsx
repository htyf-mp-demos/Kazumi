import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  Platform,
  StyleSheet,
  View as MockView,
} from 'react-native';
import { SourceCaptchaWebViewHost } from '@/collector/captcha/SourceCaptchaWebViewHost';
import {
  SourceCaptchaWebViewController,
  sourceCaptchaViews,
} from '@/collector/captcha/source-captcha-controller';
const mockReload = jest.fn();
jest.mock('react-native-webview', () => {
  const R = require('react');
  return {
    __esModule: true,
    default: R.forwardRef((p: any, ref: any) => {
      const latest = R.useRef(p);
      latest.current = p;
      R.useImperativeHandle(
        ref,
        () => ({ injectJavaScript: jest.fn(), reload: () => mockReload(latest.current) }),
        [],
      );
      return <MockView testID="mock-captcha-webview" {...p} />;
    }),
  };
});
it('commits the current verification script before reloading the same URL', async () => {
  mockReload.mockClear();
  const controller = new SourceCaptchaWebViewController();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
    await Renderer.act(async () => { await controller.init(); });
    await Renderer.act(async () => {
      await controller.loadPageForCustomScript('https://fixture.test/', 'return "first-script";');
    });
    await Renderer.act(async () => {
      await controller.loadPageForCustomScript('https://fixture.test/', 'return "second-script";');
    });
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(mockReload.mock.calls[0][0].injectedJavaScript).toContain('second-script');
    expect(mockReload.mock.calls[0][0].injectedJavaScript).not.toContain('first-script');
  } finally {
    await Renderer.act(async () => { controller.dispose(); tree?.unmount(); });
  }
});

it.each(['ios', 'android'] as const)(
  'passes the API method, body and headers to the %s WebView and replaces a changed request',
  async os => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    const controller = new SourceCaptchaWebViewController();
    const navigation = {
      method: 'POST' as const,
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'FixtureAgent' },
      body: '{"keyword":"first"}',
    };
    let tree!: Renderer.ReactTestRenderer;
    mockReload.mockClear();
    try {
      await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
      await Renderer.act(async () => { await controller.init(); });
      await Renderer.act(async () => {
        await controller.loadPageForCustomScript('https://fixture.test/search', 'return true;', navigation);
      });
      const before = tree.root.findByProps({ testID: 'mock-captcha-webview' });
      expect(before.props.source).toEqual({ uri: 'https://fixture.test/search', ...navigation });
      expect(before.props.userAgent).toBe('FixtureAgent');
      await Renderer.act(async () => {
        await controller.loadPageForCustomScript('https://fixture.test/search', 'return false;', navigation);
      });
      expect(mockReload).toHaveBeenCalledTimes(1);
      await Renderer.act(async () => {
        await controller.loadPageForCustomScript('https://fixture.test/search', 'return false;', {
          ...navigation, body: '{"keyword":"second"}',
        });
      });
      const after = tree.root.findByProps({ testID: 'mock-captcha-webview' });
      expect(after).not.toBe(before);
      expect(after.props.source.body).toBe('{"keyword":"second"}');
      expect(mockReload).toHaveBeenCalledTimes(1);
    } finally {
      await Renderer.act(async () => { controller.dispose(); tree?.unmount(); });
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
  },
);
it('reloads repeated image pages once, but lets a changed URL navigate normally', async () => {
  mockReload.mockClear();
  const controller = new SourceCaptchaWebViewController();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
    await Renderer.act(async () => { await controller.init(); });
    await Renderer.act(async () => { await controller.loadPage('https://fixture.test/one', '//img'); });
    expect(mockReload).not.toHaveBeenCalled();
    await Renderer.act(async () => { await controller.loadPage('https://fixture.test/one', '//img'); });
    expect(mockReload).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => { await controller.loadPage('https://fixture.test/two', '//img'); });
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(tree.root.findByProps({ testID: 'mock-captcha-webview' }).props.source.uri)
      .toBe('https://fixture.test/two');
  } finally {
    await Renderer.act(async () => { controller.dispose(); tree?.unmount(); });
  }
});
it('does not add a reload when repeated requests precede the first native render', async () => {
  mockReload.mockClear();
  const controller = new SourceCaptchaWebViewController();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await controller.init();
    await controller.loadPage('https://fixture.test/one', '//img');
    await controller.loadPage('https://fixture.test/one', '//img');
    await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
    expect(mockReload).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ testID: 'mock-captcha-webview' }).props.source.uri)
      .toBe('https://fixture.test/one');
  } finally {
    await Renderer.act(async () => { controller.dispose(); tree?.unmount(); });
  }
});
it('does not treat an error-ending navigation after a button click as a successful verification', async () => {
  const controller = new SourceCaptchaWebViewController();
  const gone = jest.fn(), logs = jest.fn();
  controller.disappeared(gone);
  controller.logs(logs);
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
    await Renderer.act(async () => { await controller.init(); });
    await Renderer.act(async () => {
      await controller.loadPageForButtonClick('https://fixture.test/', '//button');
    });
    const web = tree.root.findByProps({ testID: 'mock-captcha-webview' });
    const id = sourceCaptchaViews.snapshot()[0].id;
    await Renderer.act(async () => {
      web.props.onMessage({ nativeEvent: { data: JSON.stringify({
        kind: 'kazumi-source-captcha', owner: id, handler: 'ButtonClickedBridge', args: [],
      }) } });
      web.props.onLoadStart({ nativeEvent: { url: 'https://fixture.test/' } });
      web.props.onError({ nativeEvent: { description: 'connection lost' } });
      // RN WebView calls onLoadEnd after onError as well as after onLoad.
      web.props.onLoadEnd?.({ nativeEvent: { description: 'connection lost' } });
    });
    expect(logs).toHaveBeenCalledWith('[Captcha WebView] Error: connection lost');
    expect(gone).not.toHaveBeenCalled();
    await Renderer.act(async () => {
      web.props.onLoad({ nativeEvent: { url: 'https://fixture.test/' } });
      web.props.onLoadEnd?.({ nativeEvent: { url: 'https://fixture.test/' } });
    });
    expect(gone).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => { controller.dispose(); tree?.unmount(); });
  }
});

it('settles an outstanding page evaluation when its native WebView unmounts', async () => {
  const controller = new SourceCaptchaWebViewController();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SourceCaptchaWebViewHost />); });
    await Renderer.act(async () => { await controller.init(); });
    const pending = controller.getPageHtml();
    let settled = false;
    void pending.then(() => { settled = true; });
    await Renderer.act(async () => { tree.unmount(); });
    await Promise.resolve();
    expect(settled).toBe(true);
    await expect(pending).resolves.toBe('');
    await expect(controller.getUserAgent()).resolves.toBe('');
  } finally {
    controller.dispose();
  }
});
it.each(['ios', 'android'] as const)(
  'keeps the%sheadless viewport screen-sized inside a clipped noninteractive1point host without global cookie clearing',
  async os => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    Dimensions.set({
      window: { width: 402, height: 926, scale: 2, fontScale: 1 },
    });
    let tree!: Renderer.ReactTestRenderer;
    const controller = new SourceCaptchaWebViewController();
    try {
      await Renderer.act(async () => {
        tree = Renderer.create(<SourceCaptchaWebViewHost />);
      });
      let ready!: Promise<void>;
      await Renderer.act(async () => {
        ready = controller.init();
      });
      await ready;
      await Renderer.act(async () =>
        controller.loadPage('https://fixture.test/', '//img', '//input'),
      );
      const web = tree.root.findAllByProps({
        testID: 'mock-captcha-webview',
      })[0];
      expect(StyleSheet.flatten(web.props.style)).toMatchObject({
        width: 402,
        height: 926,
      });
      expect(web.props).toMatchObject({
        sharedCookiesEnabled: false,
        useSharedProcessPool: false,
        incognito: os === 'ios',
        source: { uri: 'https://fixture.test/' },
        mediaPlaybackRequiresUserAction: true,
      });
      expect(web.props.injectedJavaScriptBeforeContentLoaded).toContain(
        'CaptchaImageBridge',
      );
      expect(
        web.props.onShouldStartLoadWithRequest({ url: 'file:///private/data' }),
      ).toBe(false);
    } finally {
      await Renderer.act(async () => {
        controller.dispose();
        tree?.unmount();
      });
      Object.defineProperty(Platform, 'OS', {
        value: original,
        configurable: true,
      });
    }
    expect(sourceCaptchaViews.snapshot()).toHaveLength(0);
  },
);
