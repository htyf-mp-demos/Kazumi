import jssdk from '@htyf-mp/js-sdk';
import { TurboModuleRegistry } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import { decodeRuleJson } from '@/collector/parse/rule-json';
import { sourceUserAgents } from '@/content/source-user-agents';
import {
  parseTraceResponseText,
  pickTraceImage,
  searchTrace,
  type TraceImage,
} from '@/services/trace-search';
import { traceEpisode } from '@/utils/source-image-search';
jest.mock('@htyf-mp/js-sdk', () => ({ __esModule:true, default:{ launchImageLibrary:jest.fn() } }));
const mockPickNativePhoto = jest.fn();
const mockLaunchNativePicker = jest.fn((_options:unknown, callback:(result:unknown) => void) => { void mockPickNativePhoto().then(callback); });
jest.mock('@dr.pogodin/react-native-fs', () => ({
  stat: jest.fn(),
  readFile: jest.fn(),
}));
const originalFetch = globalThis.fetch,
  image: TraceImage = {
    uri: 'file:///tmp/original.png',
    path: '/tmp/original.png',
    name: 'original.png',
    size: 4,
  };
beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = jest.fn();
  const get = TurboModuleRegistry.get.bind(TurboModuleRegistry);
  jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'ImagePicker' ? ({launchImageLibrary:mockLaunchNativePicker} as never) : get(name));
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
  jest.restoreAllMocks();
});
test('picker cancellation is separate from an original-size file; actual stat wins and no compression options are sent', async () => {
  jest
    .mocked(mockPickNativePhoto)
    .mockResolvedValueOnce({ didCancel: true });
  expect(await pickTraceImage()).toBeNull();
  expect(FS.stat).not.toHaveBeenCalled();
  jest.mocked(mockPickNativePhoto).mockResolvedValueOnce({
    assets: [
      {
        uri: 'file:///tmp/%E6%88%AA%E5%9B%BE.png',
        fileName: 'metadata.jpg',
        fileSize: 1,
      },
    ],
  });
  jest.mocked(FS.stat).mockResolvedValueOnce({ size: 26214401 } as any);
  expect(await pickTraceImage()).toEqual({
    uri: 'file:///tmp/%E6%88%AA%E5%9B%BE.png',
    path: '/tmp/截图.png',
    name: '截图.png',
    size: 26214401,
  });
  expect(mockPickNativePhoto).toHaveBeenLastCalledWith();
  expect(mockLaunchNativePicker).toHaveBeenCalledWith(expect.objectContaining({mediaType:'photo', quality:1, maxWidth:0, maxHeight:0, selectionLimit:1}), expect.any(Function));
  expect(jssdk.launchImageLibrary).not.toHaveBeenCalled();
  expect(globalThis.fetch).not.toHaveBeenCalled();
  expect(FS.readFile).not.toHaveBeenCalled();
});
test('content-provider fallback measures real bytes when no native size is available', async () => {
  jest.mocked(mockPickNativePhoto).mockResolvedValueOnce({
    assets: [{ uri: 'content://media/image/1', fileName: 'shot.png' }],
  });
  jest.mocked(FS.stat).mockRejectedValueOnce(Error('not a file path'));
  jest.mocked(FS.readFile).mockResolvedValueOnce('AID/EA==');
  expect(await pickTraceImage()).toEqual({
    uri: 'content://media/image/1',
    path: 'content://media/image/1',
    name: 'shot.png',
    size: 4,
  });
  jest
    .mocked(mockPickNativePhoto)
    .mockResolvedValueOnce({ errorCode: 'permission', errorMessage: 'denied' });
  await expect(pickTraceImage()).rejects.toThrow();
});
test('reports a missing or failing native picker without using the host SDK', async () => {
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValueOnce(null);
  await expect(pickTraceImage()).rejects.toThrow('当前环境不支持相册选择');
  mockLaunchNativePicker.mockImplementationOnce(() => { throw Error('native picker failed'); });
  await expect(pickTraceImage()).rejects.toThrow('native picker failed');
  expect(jssdk.launchImageLibrary).not.toHaveBeenCalled();
});
test('file request posts original bytes as image/jpeg with Source public headers, never multipart', async () => {
  jest.mocked(FS.readFile).mockResolvedValueOnce('AID/EA==');
  const text = jest.fn(async () => '{"frameCount":0,"result":[]}');
  jest
    .mocked(globalThis.fetch)
    .mockResolvedValueOnce({ ok: true, text } as any);
  expect(await searchTrace({ kind: 'file', image })).toEqual({
    error: null,
    results: [],
  });
  const [url, options] = jest.mocked(globalThis.fetch).mock.calls[0];
  expect(url).toBe('https://api.trace.moe/search?anilistInfo=2');
  expect(options?.body).toBeInstanceOf(ArrayBuffer);
  expect(Array.from(new Uint8Array(options!.body as ArrayBuffer))).toEqual([
    0, 128, 255, 16,
  ]);
  expect(options?.headers).toEqual({
    'Content-Type': 'image/jpeg',
    referer: '',
    'user-agent': expect.any(String),
  });
  expect(sourceUserAgents).toContain(
    (options!.headers as Record<string, string>)['user-agent'],
  );
  expect(text).toHaveBeenCalledTimes(1);
});
test('URL request preserves the exact query value without a body; server errors can coexist with results', async () => {
  jest.mocked(globalThis.fetch).mockResolvedValueOnce({
    ok: true,
    text: async () => '{"error":"部分提示","result":[{"filename":"one"}]}',
  } as any);
  const url = 'https://a/图 image.png?a=1&x=+';
  const result = await searchTrace({ kind: 'url', url });
  const [endpoint, options] = jest.mocked(globalThis.fetch).mock.calls[0];
  expect(new URL(String(endpoint)).searchParams.get('url')).toBe(url);
  expect(options?.body).toBeUndefined();
  expect(options?.method).toBe('POST');
  expect(options?.headers).not.toHaveProperty('Content-Type');
  expect(result.error).toBe('部分提示');
  expect(result.results).toHaveLength(1);
  expect(FS.readFile).not.toHaveBeenCalled();
});
test('typed JSON rejects double IDs, preserves int64 episodes, and does not alter default rule JSON numbers', () => {
  const result = parseTraceResponseText(
    '{"frameCount":9223372036854775807,"result":[{"episode":[9223372036854775807,-9223372036854775808,1.0],"from":1.0}]}',
  );
  expect(traceEpisode(result.results[0].episode)).toBe(
    '第 9223372036854775807 / -9223372036854775808 / 1 集',
  );
  expect(() =>
    parseTraceResponseText('{"result":[{"anilist":{"id":1.0}}]}'),
  ).toThrow();
  expect(() => parseTraceResponseText('{"result":[{"anilist":1}]}')).toThrow();
  expect(decodeRuleJson('{"a":1.0,"b":-0,"text":"1.0"}')).toEqual({
    a: 1,
    b: 0,
    text: '1.0',
  });
  const seen: string[] = [];
  expect(
    decodeRuleJson('[1.0,-0,9223372036854775807,"1"]', raw => {
      seen.push(raw);
      return raw;
    }),
  ).toEqual(['1.0', '-0', '9223372036854775807', '1']);
  expect(seen).toEqual(['1.0', '-0', '9223372036854775807']);
});
test('HTTP failure and the explicit fetch budget reject, with timers released', async () => {
  jest
    .mocked(globalThis.fetch)
    .mockResolvedValueOnce({ ok: false, text: jest.fn() } as any);
  await expect(
    searchTrace({ kind: 'url', url: 'https://a' }),
  ).rejects.toThrow();
  jest.useFakeTimers();
  jest
    .mocked(globalThis.fetch)
    .mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () =>
            reject(Error('aborted')),
          ),
        ),
    );
  const work = searchTrace({ kind: 'url', url: 'https://a' }),
    assertion = expect(work).rejects.toThrow('aborted');
  jest.advanceTimersByTime(12000);
  await assertion;
  expect(jest.getTimerCount()).toBe(0);
});
