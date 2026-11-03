import { SourceImageSearchSession } from '@/services/source-image-search-session';
import {
  TRACE_MAX_IMAGE_BYTES,
  type TraceImage,
  type TraceResponse,
} from '@/services/trace-search';
const deferred = <T>() => {
  let resolve!: (value: T) => void, reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const file: TraceImage = {
  uri: 'file:///shot.png',
  path: '/shot.png',
  name: 'shot.png',
  size: 100,
};
function setup() {
  const deps = {
    pick: jest.fn<Promise<TraceImage | null>, []>(async () => file),
    clipboard: jest.fn(async () => 'https://a/shot.png'),
    request: jest.fn<Promise<TraceResponse>, any[]>(async () => ({
      error: null,
      results: [],
    })),
    publish: jest.fn(),
    focusUrl: jest.fn(),
    blur: jest.fn(),
    reveal: jest.fn(),
  };
  return { session: new SourceImageSearchSession(deps), deps };
}
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});
test('URL preview debounce ignores trim-only/cursor changes, switches source immediately and never recognizes during selection', async () => {
  const { session, deps } = setup();
  session.changeSource(true);
  session.changeUrl(' https://a/image ');
  jest.advanceTimersByTime(499);
  expect(session.snapshot().previewUrl).toBe('');
  jest.advanceTimersByTime(1);
  expect(session.snapshot().previewUrl).toBe('https://a/image');
  session.changeUrl('https://a/image  ');
  expect(session.snapshot().previewUrl).toBe('https://a/image');
  session.changeUrl('https://b/new');
  session.changeSource(false);
  expect(session.snapshot().previewUrl).toBe('https://b/new');
  session.changeSource(true);
  expect(session.snapshot().previewUrl).toBe('https://b/new');
  session.changeUrl('invalid');
  jest.advanceTimersByTime(1000);
  expect(session.hasImage()).toBe(false);
  await session.search();
  expect(deps.focusUrl).toHaveBeenCalled();
  expect(session.snapshot().inputError).toBe(
    '请输入有效的 HTTP 或 HTTPS 图片链接',
  );
  session.changeSource(false);
  await session.pick();
  expect(deps.request).not.toHaveBeenCalled();
  expect(session.snapshot().image).toEqual(file);
  session.dispose();
});
test('picker cancel/oversize/error preserve the previous file and results; exactly25MB is accepted', async () => {
  const { session, deps } = setup();
  await session.pick();
  await session.search();
  deps.pick.mockResolvedValueOnce(null);
  await session.pick();
  expect(session.snapshot().image).toBe(file);
  expect(session.snapshot().error).toBe('未找到匹配结果');
  deps.pick.mockResolvedValueOnce({ ...file, size: TRACE_MAX_IMAGE_BYTES + 1 });
  await session.pick();
  expect(session.snapshot().inputError).toBe(
    '图片超过 25 MB，请换一张较小的截图',
  );
  expect(session.snapshot().image).toBe(file);
  deps.pick.mockRejectedValueOnce(Error('permission'));
  await session.pick();
  expect(session.snapshot().inputError).toBe(
    '无法读取图片，请重新选择并检查相册权限',
  );
  deps.pick.mockResolvedValueOnce({
    ...file,
    name: 'limit',
    size: TRACE_MAX_IMAGE_BYTES,
  });
  await session.pick();
  expect(session.snapshot().image?.name).toBe('limit');
  expect(session.snapshot().error).toBe('');
  session.dispose();
});
test('busy guards and delayed clipboard checks mirror Source; empty/invalid/failed paste uses exact inline errors', async () => {
  const { session, deps } = setup();
  session.changeSource(true);
  deps.clipboard.mockResolvedValueOnce('');
  await session.paste();
  expect(session.snapshot().inputError).toBe('剪贴板里还没有图片链接');
  deps.clipboard.mockResolvedValueOnce('ftp://a');
  await session.paste();
  expect(session.snapshot().inputError).toBe(
    '请输入以 https:// 或 http:// 开头的图片链接',
  );
  deps.clipboard.mockRejectedValueOnce(Error('clipboard'));
  await session.paste();
  expect(session.snapshot().inputError).toBe('无法读取剪贴板，请手动粘贴链接');
  const clip = deferred<string>();
  deps.clipboard.mockReturnValueOnce(clip.promise);
  const pending = session.paste();
  session.changeSource(false);
  clip.resolve('https://late');
  await pending;
  expect(session.snapshot().url).toBe('ftp://a');
  const pick = deferred<TraceImage | null>();
  deps.pick.mockReturnValueOnce(pick.promise);
  const selecting = session.pick();
  session.changeSource(true);
  await session.paste();
  await session.search();
  expect(session.snapshot().useUrl).toBe(false);
  expect(deps.request).not.toHaveBeenCalled();
  pick.resolve(file);
  await selecting;
  session.dispose();
});
test('search begins/reveals once and user scroll suppresses completion reveal; mode-specific failures and partial results remain distinct', async () => {
  const { session, deps } = setup();
  await session.pick();
  const pending = deferred<TraceResponse>();
  deps.request.mockReturnValueOnce(pending.promise);
  const search = session.search();
  expect(session.snapshot().searching).toBe(true);
  expect(deps.reveal).toHaveBeenCalledTimes(1);
  await session.search();
  expect(deps.request).toHaveBeenCalledTimes(1);
  session.userScroll();
  pending.resolve({ error: '服务提示', results: [] });
  await search;
  expect(session.snapshot().error).toBe('服务提示');
  expect(deps.reveal).toHaveBeenCalledTimes(1);
  deps.request.mockRejectedValueOnce(Error('network'));
  await session.search();
  expect(session.snapshot().error).toBe('图片搜索失败，请稍后重试');
  session.changeSource(true);
  session.changeUrl('https://a');
  deps.request.mockRejectedValueOnce(Error('network'));
  await session.search();
  expect(session.snapshot().error).toBe(
    '图片搜索失败，请检查图片地址或稍后重试',
  );
  expect(deps.request).toHaveBeenLastCalledWith({
    kind: 'url',
    url: 'https://a',
  });
  expect(deps.reveal).toHaveBeenCalledTimes(5);
  session.dispose();
});
test('disposing cancels preview and suppresses late picker/request publication', async () => {
  const { session, deps } = setup();
  session.changeSource(true);
  session.changeUrl('https://a');
  const pending = deferred<TraceResponse>();
  deps.request.mockReturnValueOnce(pending.promise);
  const work = session.search();
  const count = deps.publish.mock.calls.length;
  session.dispose();
  pending.resolve({ error: null, results: [] });
  await work;
  jest.advanceTimersByTime(1000);
  expect(deps.publish).toHaveBeenCalledTimes(count);
});
