import { requestSourceSiteText } from '@/collector/http/source-site-request';
import { HttpResponseError } from '@/collector/http/source-site-errors';

const { FixtureXhr } = require('../test-support/idle166-xhr.cjs');
const RawHeaders = jest.requireActual('whatwg-fetch').Headers;
const oldHeaders = Object.getOwnPropertyDescriptor(globalThis, 'Headers')!;
const oldXhr = Object.getOwnPropertyDescriptor(globalThis, 'XMLHttpRequest');
let xhr: any;

beforeEach(() => {
  jest.useFakeTimers();
  // Same complete Headers wrapper as the local HTYF sandbox: an arrow calling
  // rawHeaders.apply(rawWindow,args). It is callable but cannot be constructed.
  const rawWindow = { Headers: RawHeaders };
  const rawHeaders = rawWindow.Headers;
  const sandboxHeaders = (...args: any[]) => rawHeaders.apply(rawWindow, args);
  Object.defineProperty(globalThis, 'Headers', {
    configurable: true,
    enumerable: oldHeaders.enumerable,
    writable: true,
    value: sandboxHeaders,
  });
  Object.defineProperty(globalThis, 'XMLHttpRequest', {
    configurable: true,
    writable: true,
    value: function WrappedXMLHttpRequest() {
      return (xhr = new FixtureXhr());
    },
  });
});
afterEach(() => {
  Object.defineProperty(globalThis, 'Headers', oldHeaders);
  if (oldXhr) Object.defineProperty(globalThis, 'XMLHttpRequest', oldXhr);
  else delete (globalThis as any).XMLHttpRequest;
  jest.useRealTimers();
});

test('successful provider response remains successful under actual sandbox Headers shape', async () => {
  const pending = requestSourceSiteText('https://fixture.test/search', {
    method: 'GET',
    headers: {},
  });
  xhr.headersArrived(200, 'Content-Type: text/html');
  xhr.complete([60, 104, 49, 62, 111, 107, 60, 47, 104, 49, 62]);
  await expect(pending).resolves.toEqual({ status: 200, text: '<h1>ok</h1>' });
  expect(jest.getTimerCount()).toBe(0);
});

test('bad response retains challenge headers and decoded body instead of a constructor error', async () => {
  const pending = requestSourceSiteText('https://fixture.test/search', {
    method: 'GET',
    headers: {},
  }).catch(error => error);
  xhr.headersArrived(403, 'CF-Mitigated: challenge\r\nX-Test: first\r\nx-test: second');
  xhr.complete([0xc3, 0xa9]);
  const error = await pending;
  expect(error).toBeInstanceOf(HttpResponseError);
  expect(error.body).toBe('é');
  expect(error.status).toBe(403);
  expect(error.headers.get('cf-mitigated')).toBe('challenge');
  expect(error.headers.get('X-Test')).toBe('first, second');
  expect(jest.getTimerCount()).toBe(0);
});
