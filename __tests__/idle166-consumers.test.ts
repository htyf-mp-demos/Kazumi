import { HttpClient } from '@/collector/http/http-client';
import { apiRequest } from '@/collector/engine/api-stage';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const previous = globalThis.XMLHttpRequest;
beforeEach(() => {
  Object.defineProperty(globalThis, 'XMLHttpRequest', {
    configurable: true,
    writable: true,
    value: FixtureXhr,
  });
  instances.length = 0;
});
afterEach(() => {
  Object.defineProperty(globalThis, 'XMLHttpRequest', {
    configurable: true,
    writable: true,
    value: previous,
  });
  jest.restoreAllMocks();
});
test('actual shared site consumer selects public XHR and preserves Source form wire,without falling back/retrying Fetch', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const pending = new HttpClient().postFormText(
    'https://fixture.test/',
    { q: '中文 two', empty: '' },
    { Cookie: 'manual=1' },
  );
  const x = instances[0];
  expect(x.method).toBe('POST');
  expect(x.body).toBe('q=%E4%B8%AD%E6%96%87+two&empty=');
  expect(x.headers.Cookie).toBe('manual=1');
  x.headersArrived();
  x.complete([111, 107]);
  expect(await pending).toEqual({ status: 200, text: 'ok' });
  expect(fetch).not.toHaveBeenCalled();
});
test('actual API path keeps JSON text and caller ownership; late native body cannot publish or parse', async () => {
  const owner = new AbortController(),
    publish = jest.fn(),
    rule = createEmptyPluginRule();
  const pending = apiRequest(
    rule,
    { url: 'https://fixture.test/' },
    {},
    owner.signal,
    publish,
  ).catch(e => e);
  const x = instances[0];
  x.headersArrived();
  const old = x.onload;
  owner.abort('departed');
  const error = await pending;
  expect(error).toMatchObject({ type: 'cancel' });
  x.response = Uint8Array.from([123, 125]).buffer;
  old();
  expect(publish).not.toHaveBeenCalled();
  expect(x.aborts).toBe(1);
});
test('actual API path publishes source-decoded raw data then parses the same response', async () => {
  const publish = jest.fn(),
    rule = createEmptyPluginRule();
  const pending = apiRequest(
    rule,
    { url: 'https://fixture.test/' },
    {},
    undefined,
    publish,
  );
  const x = instances[0];
  x.headersArrived();
  x.complete([123, 34, 110, 34, 58, 49, 125]);
  await pending;
  expect(publish).toHaveBeenCalledWith('{"n":1}');
});
