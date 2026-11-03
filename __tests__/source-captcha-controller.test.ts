import {
  SourceCaptchaWebViewController,
  sourceCaptchaViews,
} from '@/collector/captcha/source-captcha-controller';
import { SourceCaptchaVerificationService } from '@/collector/captcha/source-captcha-service';
const vm = require('node:vm');
const controllers: SourceCaptchaWebViewController[] = [];
function setup() {
  const controller = new SourceCaptchaWebViewController();
  controllers.push(controller);
  const init = controller.init(),
    view = sourceCaptchaViews.snapshot().at(-1)!;
  const value = {
    href: 'https://fixture.test/',
    cookie: 'a=1',
    html: '<ready/>',
    agent: 'FixtureUA',
  };
  const context: any = {
    Promise,
    location: {
      get href() {
        return value.href;
      },
    },
    navigator: {
      get userAgent() {
        return value.agent;
      },
    },
    document: {
      readyState: 'complete',
      get cookie() {
        return value.cookie;
      },
      documentElement: {
        get outerHTML() {
          return value.html;
        },
      },
    },
    ReactNativeWebView: {
      postMessage: (raw: string) => controller.message(raw),
    },
  };
  context.window = context;
  const inject = jest.fn((script: string) =>
    vm.runInNewContext(script, context),
  );
  controller.attach(inject);
  return { controller, init, view, value, context, inject };
}
afterEach(() => {
  controllers.splice(0).forEach(c => c.dispose());
});
it('allows the service initialization timeout to proceed when the native view has not attached', async () => {
  jest.useFakeTimers();
  const controller = new SourceCaptchaWebViewController();
  controllers.push(controller);
  const service = new SourceCaptchaVerificationService({
    controller: () => controller,
    saveCookies: jest.fn(),
  });
  const ready = jest.fn();
  controller.initialized(ready);
  let finished = false;
  try {
    const operation = service.loadForCustomScript(
      'https://fixture.test/',
      'return true;',
      { pluginName: 'fixture', onVerified: jest.fn() },
    ).then(() => { finished = true; });
    await jest.advanceTimersByTimeAsync(9999);
    expect(finished).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(finished).toBe(true);
    await operation;
    expect(sourceCaptchaViews.snapshot().at(-1)).toMatchObject({
      uri: 'https://fixture.test/',
    });
    expect(sourceCaptchaViews.snapshot().at(-1)?.endScript).toContain('return true;');
    expect(ready).not.toHaveBeenCalled();
    controller.attach(jest.fn());
    controller.attach(jest.fn());
    expect(ready).toHaveBeenCalledTimes(1);
  } finally {
    service.dispose();
    jest.useRealTimers();
  }
});
it('evaluates actual document/UA reads and never attributes another origin cookies to the requested source', async () => {
  const t = setup();
  await t.init;
  expect(await t.controller.getPageHtml()).toBe('<ready/>');
  expect(await t.controller.getUserAgent()).toBe('FixtureUA');
  expect(await t.controller.getCookieString('https://fixture.test/path')).toBe(
    'a=1',
  );
  expect(await t.controller.getCookieString('https://other.test/')).toBe('');
});

it('matches browser origins even when React Native URL parses root queries and default ports differently', async () => {
  const t = setup();
  await t.init;
  const originalURL = globalThis.URL;
  globalThis.URL = require('react-native/Libraries/Blob/URL').URL;
  try {
    t.value.href = 'https://fixture.test/search';
    await expect(t.controller.getCookieString('https://FIXTURE.test?query=anime')).resolves.toBe('a=1');
    await expect(t.controller.getCookieString('https://fixture.test:443/search')).resolves.toBe('a=1');
    await expect(t.controller.getCookieString('https://fixture.test:444/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('http://fixture.test/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('https://fixture.test.evil.test/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('https://fixture.test:0/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('https://fixture.test:65536/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('https://fixture.test:notaport/search')).resolves.toBe('');
    await expect(t.controller.getCookieString('https://fixture.test@evil.test/search')).resolves.toBe('');
    t.value.href = 'https://fixture.test:0/search';
    await expect(t.controller.getCookieString('https://fixture.test:0/')).resolves.toBe('a=1');
    await expect(t.controller.getCookieString('https://fixture.test/')).resolves.toBe('');
    t.value.href = 'https://[::1]/search';
    await expect(t.controller.getCookieString('https://[::1]:443?x=1')).resolves.toBe('a=1');
    await expect(t.controller.getCookieString('https://[::1]:444/')).resolves.toBe('');
    t.value.href = 'about:blank';
    await expect(t.controller.getCookieString('about:blank')).resolves.toBe('');
  } finally {
    globalThis.URL = originalURL;
  }
});

it.each([
  ['https://EXAMPLE.test?x=1', 'https://example.test/ok'],
  ['https://example.test:00443/', 'https://example.test/ok'],
  ['http://example.test:80/', 'http://example.test/ok'],
  ['https://example.test:0/', 'https://example.test:0/ok'],
  ['https://user:pass@example.test/', 'https://example.test/ok'],
  ['https://%65xample.test/', 'https://example.test/ok'],
  ['https://127.1/', 'https://127.0.0.1/ok'],
  ['https://例子.测试/', 'https://xn--fsqu00a.xn--0zwm56d/ok'],
  ['https://[2001:0DB8:0:0:0:0:0:1]/', 'https://[2001:db8::1]/ok'],
])('recognizes equivalent browser origins %s and %s', async (requested, actual) => {
  const t = setup();
  await t.init;
  t.value.href = actual;
  await expect(t.controller.getCookieString(requested)).resolves.toBe('a=1');
});

it.each([
  ['https://例子.测试/', 'https://xn--fsqu00a.xn--0zwm56d.evil.test/'],
  ['https://[2001:db8::1]/', 'https://[2001:db8::2]/'],
  ['https://127.1/', 'https://127.0.0.2/'],
  ['https://example.test:0/', 'https://example.test/'],
])('rejects cookies from distinct browser origins %s and %s', async (requested, actual) => {
  const t = setup();
  await t.init;
  t.value.href = actual;
  await expect(t.controller.getCookieString(requested)).resolves.toBe('');
});

it('matches browser origin equivalence across representative canonical and adversarial URLs', async () => {
  const t = setup();
  await t.init;
  const BrowserURL = require('node:url').URL as typeof URL;
  const urls = [
    'https://example.test', 'HTTPS://EXAMPLE.TEST?x=1',
    'https://example.test:443/a', 'https://example.test:0/a',
    'https://example.test:444/a', 'http://example.test/a',
    'https://user:pass@example.test/a', 'https://example.test.evil.test/a',
    'https://example.test./a', 'https://%65xample.test/a',
    'https://example.test\\@evil.test/a', 'https://例子.测试/a',
    'https://xn--fsqu00a.xn--0zwm56d/a', 'https://faß.de/a',
    'https://xn--fa-hia.de/a', 'http://0177.1/a',
    'http://127.0.0.1/a', 'https://[2001:db8::1]/a',
    'https://[2001:0DB8:0:0:0:0:0:1]/a', 'https://[2001:db8::2]/a',
  ];
  for (const requested of urls) {
    const expectedOrigin = new BrowserURL(requested).origin;
    for (const actual of urls) {
      const page = new BrowserURL(actual);
      t.value.href = page.href;
      const cookie = await t.controller.getCookieString(requested);
      expect({ requested, actual, cookie }).toEqual({
        requested, actual, cookie: expectedOrigin === page.origin ? 'a=1' : '',
      });
    }
  }
});

it('saves same-origin cookies after an actual custom-JavaScript verification signal', async () => {
  const t = setup();
  await t.init;
  t.value.href = 'https://fixture.test/results';
  const saveCookies = jest.fn();
  const originalURL = globalThis.URL;
  globalThis.URL = require('react-native/Libraries/Blob/URL').URL;
  const service = new SourceCaptchaVerificationService({
    controller: () => t.controller,
    saveCookies,
  });
  let onVerified!: (html: string) => void;
  const verified = new Promise<string>(resolve => { onVerified = resolve; });
  try {
    const loading = service.loadForCustomScript(
      'https://FIXTURE.test?query=anime',
      'return true;',
      { pluginName: 'fixture', onVerified },
    );
    t.controller.attach(t.inject);
    await loading;
    vm.runInNewContext(
      t.controller.bridgeScript() + sourceCaptchaViews.snapshot().at(-1)!.endScript,
      t.context,
    );
    await expect(verified).resolves.toBe('<ready/>');
    expect(saveCookies).toHaveBeenCalledWith(
      'fixture', 'https://FIXTURE.test?query=anime', 'a=1', 'FixtureUA',
    );
  } finally {
    service.dispose();
    globalThis.URL = originalURL;
  }
});
it('executes the newline-prefixed Source submission IIFE, including native input setter/events/button click', async () => {
  const t = setup(),
    calls: string[] = [];
  await t.init;
  const input = {
    focus: () => calls.push('focus'),
    dispatchEvent: (event: { type: string }) => calls.push(event.type),
  };
  const button = { click: () => calls.push('click') };
  t.context.HTMLInputElement = function () {};
  Object.defineProperty(t.context.HTMLInputElement.prototype, 'value', {
    set: (value: string) => calls.push(value),
  });
  t.context.Event = function (this: any, type: string) {
    this.type = type;
  };
  t.context.XPathResult = { FIRST_ORDERED_NODE_TYPE: 9 };
  t.context.document.evaluate = (xpath: string) => ({
    singleNodeValue: xpath === '//input' ? input : button,
  });
  await t.controller.submitCaptchaInteract("x'\\y", '//input', '//button');
  expect(calls).toEqual(['focus', "x'\\y", 'input', 'change', 'click']);
});
it('requires the Source found flag for absence, and a clicked flag for navigation completion', async () => {
  const t = setup(),
    gone = jest.fn(),
    image = jest.fn();
  await t.init;
  t.controller.disappeared(gone);
  t.controller.image(image);
  const send = (handler: string, value = '') =>
    t.controller.message(
      JSON.stringify({
        kind: 'kazumi-source-captcha',
        owner: t.view.id,
        handler,
        args: [value],
      }),
    );
  send('CaptchaStatusBridge', 'absent');
  expect(gone).not.toHaveBeenCalled();
  send('CaptchaImageBridge', 'data');
  send('CaptchaStatusBridge', 'absent');
  expect(image).toHaveBeenCalledWith('data');
  expect(gone).toHaveBeenCalledTimes(1);
  t.controller.loadStop();
  expect(gone).toHaveBeenCalledTimes(1);
  send('ButtonClickedBridge');
  t.controller.loadStop();
  t.controller.loadStop();
  expect(gone).toHaveBeenCalledTimes(2);
});
it('preserves Source custom true/done signals and does not treat false/fail as verification', async () => {
  const t = setup(),
    gone = jest.fn();
  await t.init;
  t.controller.disappeared(gone);
  await t.controller.loadPageForCustomScript(
    'https://fixture.test/',
    'return false;',
  );
  vm.runInNewContext(
    t.controller.bridgeScript() +
      sourceCaptchaViews.snapshot().at(-1)!.endScript,
    t.context,
  );
  expect(gone).not.toHaveBeenCalled();
  await t.controller.loadPageForCustomScript(
    'https://fixture.test/',
    'return true;',
  );
  vm.runInNewContext(
    t.controller.bridgeScript() +
      sourceCaptchaViews.snapshot().at(-1)!.endScript,
    t.context,
  );
  expect(gone).toHaveBeenCalledTimes(1);
});
it('marks repeated image URLs for reload and clears old-frame evaluations on navigation/disposal', async () => {
  const t = setup();
  await t.init;
  await t.controller.loadPage('https://fixture.test/', '//img');
  await t.controller.loadPage('https://fixture.test/', '//img');
  expect(sourceCaptchaViews.snapshot().at(-1)?.reloadOnCommit).toBe(true);
  t.controller.attach(() => {});
  const pending = t.controller.getPageHtml();
  t.controller.loadStart();
  expect(await pending).toBe('');
  const pendingAgent = t.controller.getUserAgent();
  t.controller.dispose();
  expect(await pendingAgent).toBe('');
  expect(sourceCaptchaViews.snapshot()).toHaveLength(0);
});

it('settles an unresponsive page evaluation after a bounded wait and releases its timer', async () => {
  jest.useFakeTimers();
  const t = setup();
  try {
    await t.init;
    t.controller.attach(() => {});
    const pending = t.controller.getPageHtml();
    let settled = false;
    void pending.then(() => { settled = true; });
    await jest.advanceTimersByTimeAsync(4999);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    await expect(pending).resolves.toBe('');
    await expect(t.controller.getUserAgent()).resolves.toBe('');
    expect(jest.getTimerCount()).toBe(0);
    t.controller.attach(t.inject);
    await expect(t.controller.getPageHtml()).resolves.toBe('<ready/>');
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    t.controller.dispose();
    jest.useRealTimers();
  }
});
