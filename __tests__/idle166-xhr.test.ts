import { receiveSourceXhrText } from '@/collector/http/source-xhr-text';
import {
  HttpResponseError,
  HttpCancellationError,
  HttpReceiveTimeoutError,
  HttpUnresolvedTimeoutError,
} from '@/collector/http/source-site-errors';
const { FixtureXhr } = require('../test-support/idle166-xhr.cjs');
let x: any;
const request = (signal?: AbortSignal) =>
  receiveSourceXhrText(
    'https://fixture.test/',
    { method: 'POST', headers: { Cookie: 'manual=1' }, body: 'q=1' },
    signal,
    () => x,
  ).catch(e => e);
test('returns the actual final URL when explicitly requested', async () => {
  const result = receiveSourceXhrText('https://fixture.test/source.js',
    {method:'GET',headers:{},includeResponseUrl:true}, undefined, () => x);
  x.responseURL = 'https://cdn.test/path/source.js';
  x.headersArrived(); x.complete([97]);
  expect(await result).toEqual({status:200,text:'a',url:'https://cdn.test/path/source.js'});
});
beforeEach(() => {
  jest.useFakeTimers();
  x = new FixtureXhr();
});
afterEach(() => jest.useRealTimers());
test('retains raw bytes instead of native charset decoding,exact Source replacement/BOM and manual Cookie', async () => {
  const result = request();
  expect(x).toMatchObject({
    method: 'POST',
    responseType: 'arraybuffer',
    timeout: 0,
    withCredentials: false,
    body: 'q=1',
    headers: { Cookie: 'manual=1' },
  });
  x.headersArrived(200, 'Content-Type: text/plain; charset=iso-8859-1');
  x.complete([0xef, 0xbb, 0xbf, 0xc3, 0xa9, 0xe9]);
  expect(await result).toEqual({ status: 200, text: 'é�' });
  expect(jest.getTimerCount()).toBe(0);
});
test('body idle matches Source first-chunk timeout; duplicate or empty progress does not extend unseen byte delivery', async () => {
  const result = request();
  x.headersArrived();
  await jest.advanceTimersByTimeAsync(11000);
  x.bytes(0);
  await jest.advanceTimersByTimeAsync(1000);
  const error = await result;
  expect(error).toBeInstanceOf(HttpReceiveTimeoutError);
  expect(String(error)).toBe(
    'NetworkException.NetworkExceptionType.receiveTimeout: 响应超时，请稍后重试！',
  );
  expect(x.aborts).toBe(1);
  expect(jest.getTimerCount()).toBe(0);
});
test('continuously delivered bytes may exceed fifteen seconds and finish normally', async () => {
  const result = request();
  x.headersArrived();
  await jest.advanceTimersByTimeAsync(9000);
  x.bytes(1);
  await jest.advanceTimersByTimeAsync(9000);
  x.bytes(2);
  await jest.advanceTimersByTimeAsync(9000);
  x.bytes(3);
  x.complete([97, 98, 99]);
  expect(await result).toEqual({ status: 200, text: 'abc' });
  expect(x.aborts).toBe(0);
});
test('headers reset receive deadline instead of inheriting pre-response elapsed time', async () => {
  const result = request();
  await jest.advanceTimersByTimeAsync(20000);
  x.headersArrived();
  await jest.advanceTimersByTimeAsync(11999);
  expect(x.aborts).toBe(0);
  await jest.advanceTimersByTimeAsync(1);
  expect(await result).toBeInstanceOf(HttpReceiveTimeoutError);
});
test('unobserved TCP/header phase uses explicit24s adapter budget,never fabricated Source receive or connect category', async () => {
  const result = request();
  await jest.advanceTimersByTimeAsync(23999);
  expect(x.aborts).toBe(0);
  await jest.advanceTimersByTimeAsync(1);
  const error = await result;
  expect(error).toBeInstanceOf(HttpUnresolvedTimeoutError);
  expect(error.type).toBe('transportTimeout');
  expect(error.rawError).toMatchObject({
    phase: 'beforeHeaders',
    timeoutMs: 24000,
    nativePhaseAccepted: false,
  });
});
test.each(['before', 'headers', 'body'])(
  'caller cancel at %s cleans clocks,aborts once and consumes old callbacks',
  async phase => {
    const owner = new AbortController();
    if (phase === 'before') owner.abort('cause');
    const result = request(owner.signal);
    if (phase !== 'before') {
      if (phase === 'body') x.headersArrived();
      const old = x.onload;
      owner.abort('cause');
      old();
    }
    const error = await result;
    expect(error).toBeInstanceOf(HttpCancellationError);
    expect(error.rawError).toEqual({
      kind: 'xhrCancelled',
      url: 'https://fixture.test/',
      cause: 'cause',
    });
    expect(x.aborts).toBe(phase === 'before' ? 0 : 1);
    expect(jest.getTimerCount()).toBe(0);
  },
);
test('bad status preserves original decoded captcha body and HTTP headers under existing error identity', async () => {
  const result = request();
  x.headersArrived(
    503,
    'X-Test: yes\r\nContent-Type: text/html; charset=latin1',
  );
  x.complete([0xe9]);
  const error = await result;
  expect(error).toBeInstanceOf(HttpResponseError);
  expect(error).toMatchObject({
    type: 'badResponse',
    status: 503,
    body: '�',
    rawError: { kind: 'xhrBadResponse' },
  });
  expect(error.headers.get('x-test')).toBe('yes');
});
test('opaque native error stays opaque; native timeout after real headers is response phase', async () => {
  let result = request();
  x.onerror();
  const error = await result;
  expect(error.type).toBeUndefined();
  expect(jest.getTimerCount()).toBe(0);
  x = new FixtureXhr();
  result = request();
  x.headersArrived();
  x.ontimeout();
  expect(await result).toBeInstanceOf(HttpReceiveTimeoutError);
});
test('unsupported file scheme starts no native request', async () => {
  const create = jest.fn(() => x);
  const error = await receiveSourceXhrText(
    'file:///private/a',
    { method: 'GET', headers: {} },
    undefined,
    create,
  ).catch(e => e);
  expect(error).toBeInstanceOf(Error);
  expect(create).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

test('large native buffer preserves a multibyte sequence across internal decoder windows', async () => {
  const result = request();
  x.headersArrived();
  x.complete([...new Array(65535).fill(97), 0xf0, 0x9f, 0x98, 0x80, 0xe9]);
  expect(await result).toEqual({
    status: 200,
    text: 'a'.repeat(65535) + '😀�',
  });
});
test('cancellation during boundary setup prevents native send', async () => {
  const owner = new AbortController(),
    factory = () => {
      owner.abort('setup');
      return x;
    };
  const result = await receiveSourceXhrText(
    'https://fixture.test/',
    { method: 'GET', headers: {} },
    owner.signal,
    factory,
  ).catch(e => e);
  expect(result.type).toBe('cancel');
  expect(x.sends).toBe(0);
  expect(jest.getTimerCount()).toBe(0);
});

test('terminal network failure without a header event cannot fabricate response phase', async () => {
  const result = request();
  x.status = 0;
  x.readyState = 4;
  x.onreadystatechange();
  x.ontimeout();
  const error = await result;
  expect(error).toBeInstanceOf(HttpUnresolvedTimeoutError);
  expect(error.type).toBe('transportTimeout');
});
