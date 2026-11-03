import { receiveSourceFetchText } from '@/collector/http/source-fetch-text';
import {
  HttpReceiveTimeoutError,
  HttpUnresolvedTimeoutError,
} from '@/collector/http/source-site-errors';
let finish!: (value: any) => void;
let cancel: jest.Mock;
let release: jest.Mock;
beforeEach(() => {
  jest.useFakeTimers();
  cancel = jest.fn(async () => {});
  release = jest.fn();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const fixture = () => {
  const reader = {
    read: jest.fn(
      () =>
        new Promise<any>(r => {
          finish = r;
        }),
    ),
    cancel,
    releaseLock: release,
  };
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 200,
    body: { getReader: () => reader },
  } as unknown as Response);
  return reader;
};
test('returns the actual final URL when explicitly requested', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({ok:true,status:200,url:'https://cdn.test/path/source.js',
    text:async () => 'a'} as unknown as Response);
  const result = await receiveSourceFetchText('https://fixture.test/source.js', {method:'GET',headers:{},includeResponseUrl:true});
  expect(result).toEqual({status:200,text:'a',url:'https://cdn.test/path/source.js'});
});
test('stream chunks reset idle clock and preserve split UTF8/BOM across long transfer', async () => {
  fixture();
  const result = receiveSourceFetchText('https://fixture.test/', {
    method: 'GET',
    headers: {},
  });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  for (const bytes of [[0xef, 0xbb], [0xbf, 0xe4], [0xb8], [0xad]]) {
    await jest.advanceTimersByTimeAsync(9000);
    finish({ done: false, value: new Uint8Array(bytes) });
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
  finish({ done: true });
  expect(await result).toEqual({ status: 200, text: '中' });
  expect(release).toHaveBeenCalled();
  expect(cancel).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});
test('first-body gap times out as Source receive and asks real reader to cancel', async () => {
  fixture();
  const result = receiveSourceFetchText('https://fixture.test/', {
    method: 'GET',
    headers: {},
  }).catch(e => e);
  await jest.advanceTimersByTimeAsync(12000);
  expect(await result).toBeInstanceOf(HttpReceiveTimeoutError);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
  finish({ done: false, value: new Uint8Array([1]) });
  await Promise.resolve();
  expect(jest.getTimerCount()).toBe(0);
});
test('buffered text fallback does not claim observable Source chunk clocks', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 200,
    text: () => new Promise(() => {}),
  } as unknown as Response);
  const result = receiveSourceFetchText('https://fixture.test/', {
    method: 'GET',
    headers: {},
  }).catch(e => e);
  await jest.advanceTimersByTimeAsync(12000);
  const error = await result;
  expect(error).toBeInstanceOf(HttpUnresolvedTimeoutError);
  expect(error.rawError.phase).toBe('bodyUnobservable');
});
