import * as FS from '@dr.pogodin/react-native-fs';
import { matchDanmaku } from '@/services/danmaku';
import { storage } from '@/services/storage';
import type { DanmakuEntry } from '@/utils/source-danmaku';
jest.mock('@/services/danmaku', () => ({ matchDanmaku: jest.fn() }));
import {
  enqueueDownload,
  pauseDownload,
  resumeDownload,
  priorityDownload,
  deleteDownload,
  useDownloadStore,
  configureDownloadResolver,
  enqueueEpisodeDownload,
} from '@/services/download-manager';
import { useSettingsStore } from '@/stores/settings-store';
import { parseBangumiItem } from '@/types/bangumi';
import { configureDownloadRuleProvider } from '@/services/download-rule-policy';
const mockFiles = new Map<string, string>();
const originalFetch = globalThis.fetch;
let mockJob = 0;
let mockGate: (() => void) | null = null;
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  mkdir: jest.fn(async (path: string) => {
    mockFiles.set(path, '');
  }),
  getFSInfo: jest.fn(async () => ({ freeSpace: 1e9, totalSpace: 2e9 })),
  exists: jest.fn(async (path: string) => mockFiles.has(path)),
  readFile: jest.fn(async (path: string) => mockFiles.get(path) ?? ''),
  read: jest.fn(async () => ''),
  stat: jest.fn(async (path: string) => ({
    size: mockFiles.get(path)?.length ?? 0,
  })),
  writeFile: jest.fn(async (path: string, data: string) => {
    mockFiles.set(path, data);
  }),
  moveFile: jest.fn(async (from: string, to: string) => {
    mockFiles.set(to, mockFiles.get(from) ?? '');
    mockFiles.delete(from);
  }),
  unlink: jest.fn(async (path: string) => {
    for (const key of mockFiles.keys())
      if (key === path || key.startsWith(`${path}/`)) mockFiles.delete(key);
  }),
  stopDownload: jest.fn(),
  downloadFile: jest.fn((options: any) => {
    const promise = (async () => {
      if (mockGate)
        await new Promise<void>(resolve => {
          mockGate = resolve;
        });
      mockFiles.set(options.toFile, 'video bytes');
      return { statusCode: 200, bytesWritten: 11 };
    })();
    return { jobId: ++mockJob, promise };
  }),
}));
const input = {
  bangumi: parseBangumiItem({ id: 42, name: 'test' }),
  pluginName: 'rule',
  episodeIndex: 0,
  episodeName: '第1集',
  url: 'https://example.com/a.mp4',
  headers: { Referer: 'https://example.com/' },
};

it.each([
  { name: 'wrong range', written: 4, size: 4, headers: { 'Content-Range': 'bytes 0-3/20' } },
  { name: 'truncated data', written: 2, size: 2, headers: { 'Content-Range': 'bytes 4-7/20' } },
  { name: 'missing range header', written: 4, size: 4, headers: {} },
  { name: 'incorrect local file size', written: 4, size: 2, headers: { 'Content-Range': 'bytes 4-7/20' } },
])('does not complete a ranged HLS download with $name', async ({ written, size, headers }) => {
  globalThis.fetch = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/main.m3u8', headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:5,\n#EXT-X-BYTERANGE:4@4\nmedia.mp4\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  jest.mocked(FS.downloadFile).mockImplementationOnce(options => {
    mockFiles.set(options.toFile, 'x'.repeat(size));
    return { jobId: ++mockJob, promise: Promise.resolve({ jobId: mockJob, statusCode: 206, bytesWritten: written, headers: headers as Record<string, string> }) };
  });
  enqueueDownload({ ...input, url: 'https://cdn.test/main.m3u8' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0]).toMatchObject({ state: 'failed', error: expect.stringContaining('byte-range') });
  expect([...mockFiles.keys()].some(path => path.endsWith('/index.m3u8'))).toBe(false);
  expect([...mockFiles.keys()].some(path => path.endsWith('.source.json'))).toBe(false);
});

it('accepts a verified range and refetches a truncated cached fragment on resume', async () => {
  globalThis.fetch = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/main.m3u8', headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:5,\n#EXT-X-BYTERANGE:4@4\nmedia.mp4\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  const rangedDownload: typeof FS.downloadFile = options => {
    mockFiles.set(options.toFile, 'data');
    return { jobId: ++mockJob, promise: Promise.resolve({ jobId: mockJob, statusCode: 206, bytesWritten: 4, headers: { 'content-range': 'bytes 4-7/20' } }) };
  };
  jest.mocked(FS.downloadFile).mockImplementationOnce(rangedDownload)
    .mockImplementationOnce(rangedDownload).mockImplementationOnce(rangedDownload);
  const moveWithoutOverwrite: typeof FS.moveFile = async (from, to) => {
    if (mockFiles.has(to)) throw new Error('destination exists');
    mockFiles.set(to, mockFiles.get(from) ?? '');
    mockFiles.delete(from);
  };
  jest.mocked(FS.moveFile).mockImplementationOnce(moveWithoutOverwrite)
    .mockImplementationOnce(moveWithoutOverwrite).mockImplementationOnce(moveWithoutOverwrite);
  const id = enqueueDownload({ ...input, url: 'https://cdn.test/main.m3u8' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  const fragment = [...mockFiles.keys()].find(path => path.endsWith('/index_asset_0.mp4'))!;
  expect(mockFiles.get(fragment)).toBe('data');
  mockFiles.set(fragment, 'xx');
  useDownloadStore.setState(state => ({ tasks: state.tasks.map(task => ({ ...task, state: 'paused' })) }));
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(FS.downloadFile).toHaveBeenCalledTimes(2);
  expect(mockFiles.get(fragment)).toBe('data');
  const sidecar = `${fragment}.source.json`;
  const legacyIdentity = JSON.parse(mockFiles.get(sidecar)!).slice(0, 3);
  mockFiles.set(sidecar, JSON.stringify(legacyIdentity));
  useDownloadStore.setState(state => ({ tasks: state.tasks.map(task => ({ ...task, state: 'paused' })) }));
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(FS.downloadFile).toHaveBeenCalledTimes(3);
});
async function until(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  throw new Error('download state did not settle');
}
beforeEach(() => {
  globalThis.fetch = jest.fn(async () => ({
    ok: true, url: '', headers: { get: () => null }, text: async () => 'video bytes',
  })) as unknown as typeof fetch;
  jest
    .mocked(matchDanmaku)
    .mockImplementation(async (_subject, _episode, mapped) => {
      mapped?.('9007199254740993');
      return [{ time: 1.9, type: 9, color: '#000001', text: '', source: '0' }];
    });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
  jest.mocked(matchDanmaku).mockReset();
  storage.remove('download151-old');
  configureDownloadResolver();
  configureDownloadRuleProvider();
  jest.clearAllMocks();
  mockFiles.clear();
  mockGate = null;
  useDownloadStore.setState({ tasks: [] });
  useSettingsStore.getState().reset();
});
it.each([
  { freeSpace: 0, expected: '存储空间不足 (可用: 0 B)' },
  { freeSpace: 80 * 1024 * 1024, expected: '存储空间不足 (可用: 80.0 MB)' },
  { freeSpace: 100 * 1024 * 1024 - 1, expected: '存储空间不足 (可用: 100.0 MB)' },
])('rejects downloads with insufficient space: $freeSpace', async ({ freeSpace, expected }) => {
  jest.mocked(FS.getFSInfo).mockResolvedValueOnce({
    freeSpace, totalSpace: 2e9, freeSpaceEx: freeSpace, totalSpaceEx: 2e9,
  });
  enqueueDownload(input);
  await until(() =>
    ['failed', 'complete'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''),
  );
  expect(useDownloadStore.getState().tasks[0]?.state).toBe('failed');
  expect(useDownloadStore.getState().tasks[0]?.error).toBe(expected);
  expect(FS.downloadFile).not.toHaveBeenCalled();
});

it('falls back to a direct file when the root m3u8 URL returns non-playlist content', async () => {
  const previousFetch = globalThis.fetch;
  const fetcher = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/actual-video',
    headers: { get: () => null }, text: async () => 'binary video content',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  try {
    enqueueDownload({ ...input, url: 'https://cdn.test/video.m3u8' });
    await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
    expect(useDownloadStore.getState().tasks[0]).toMatchObject({ state: 'complete', localPath: expect.stringMatching(/video\.mp4$/) });
    expect(jest.mocked(FS.downloadFile).mock.calls[0][0]).toMatchObject({ fromUrl: 'https://cdn.test/video.m3u8', headers: input.headers });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it('probes an extensionless HLS URL before starting a direct file download', async () => {
  const previousFetch = globalThis.fetch;
  const fetcher = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/redirect/master', headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:100,\nsegment.ts\n#EXT-X-ENDLIST',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  try {
    enqueueDownload({ ...input, url: 'https://cdn.test/stream?id=1' });
    await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
    expect(useDownloadStore.getState().tasks[0]).toMatchObject({ state: 'complete', localPath: expect.stringMatching(/index\.m3u8$/) });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(jest.mocked(FS.downloadFile).mock.calls.map(([options]) => options.fromUrl))
      .toEqual(['https://cdn.test/redirect/segment.ts']);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it('does not mark an empty HLS playlist as a completed offline video', async () => {
  globalThis.fetch = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/empty', headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  enqueueDownload({ ...input, url: 'https://cdn.test/empty' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0]).toMatchObject({
    state: 'failed', error: expect.stringContaining('M3U8 中未找到可下载的分片'),
  });
  expect(FS.downloadFile).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(path => path.endsWith('/index.m3u8'))).toBe(false);
});

it('fails the download when a selected master variant contains no media segments', async () => {
  globalThis.fetch = jest.fn(async (url: string | URL | Request) => ({
    ok: true, url: String(url), headers: { get: () => null },
    text: async () => String(url).endsWith('master.m3u8')
      ? '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nchild.m3u8'
      : '#EXTM3U\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  enqueueDownload({ ...input, url: 'https://cdn.test/master.m3u8' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0]).toMatchObject({
    state: 'failed', error: expect.stringContaining('M3U8 中未找到可下载的分片'),
  });
  expect(FS.downloadFile).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(path => path.endsWith('/index.m3u8'))).toBe(false);
});

it('does not call text on an oversized playlist probe when its size is declared', async () => {
  const previousFetch = globalThis.fetch;
  const body = jest.fn(async () => 'binary video content');
  globalThis.fetch = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/video.m3u8',
    headers: { get: (key: string) => key.toLowerCase() === 'content-length' ? String(2 * 1024 * 1024 + 1) : null },
    text: body,
  })) as unknown as typeof fetch;
  try {
    enqueueDownload({ ...input, url: 'https://cdn.test/video.m3u8' });
    await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
    expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
    expect(body).not.toHaveBeenCalled();
    expect(FS.downloadFile).toHaveBeenCalledTimes(1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it('falls back to native file download when XHR progress exceeds the playlist limit', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'XMLHttpRequest');
  const stopped = jest.fn();
  class Probe {
    onprogress?: (event: { loaded: number }) => void;
    open() {}
    setRequestHeader() {}
    send() { this.onprogress?.({ loaded: 2 * 1024 * 1024 + 1 }); }
    abort() { stopped(); }
  }
  Object.defineProperty(globalThis, 'XMLHttpRequest', { configurable: true, writable: true, value: Probe });
  try {
    enqueueDownload({ ...input, url: 'https://cdn.test/video.m3u8' });
    await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
    expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(jest.mocked(FS.downloadFile).mock.calls[0][0].fromUrl).toBe('https://cdn.test/video.m3u8');
  } finally {
    if (original) Object.defineProperty(globalThis, 'XMLHttpRequest', original);
    else Reflect.deleteProperty(globalThis, 'XMLHttpRequest');
  }
});

it('reports an invalid nested playlist rather than treating the root playlist as a direct video', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = jest.fn(async (url: string | URL | Request) => ({
    ok: true, url: String(url), headers: { get: () => null },
    text: async () => String(url).endsWith('master.m3u8')
      ? '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nchild.m3u8\n'
      : 'invalid child playlist',
  })) as unknown as typeof fetch;
  try {
    enqueueDownload({ ...input, url: 'https://cdn.test/master.m3u8' });
    await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
    expect(useDownloadStore.getState().tasks[0].error).toContain('不是有效 HLS 清单');
    expect(FS.downloadFile).not.toHaveBeenCalled();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it.each(['https://cdn.test/video.m3u8', 'https://cdn.test/stream?id=1'])(
  'does not fall back to a direct file on a root HTTP error: %s', async url => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = jest.fn(async () => ({ ok: false, status: 403 })) as unknown as typeof fetch;
  try {
    enqueueDownload({ ...input, url });
    await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
    expect(useDownloadStore.getState().tasks[0].error).toContain('HTTP 403');
    expect(FS.downloadFile).not.toHaveBeenCalled();
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it('downloads the parsed HLS segments when an episode resolves to an extensionless URL', async () => {
  const previousFetch = globalThis.fetch;
  const mediaHeaders = { 'User-Agent': 'Rule-Agent' };
  const fetcher = jest.fn(async () => ({
    ok: true, url: 'https://cdn.test/redirect/master', headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:100,\nsegment.ts\n#EXT-X-ENDLIST',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/stream?id=1', offset: 0, type: 'online', headers: mediaHeaders,
  }));
  try {
    enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
    await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
    expect(useDownloadStore.getState().tasks[0]).toMatchObject({ state: 'complete', localPath: expect.stringMatching(/index\.m3u8$/) });
    expect(fetcher).toHaveBeenCalledWith('https://cdn.test/stream?id=1', expect.objectContaining({ headers: mediaHeaders }));
    expect(jest.mocked(FS.downloadFile).mock.calls[0][0]).toMatchObject({ fromUrl: 'https://cdn.test/redirect/segment.ts', headers: mediaHeaders });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

it('uses ephemeral resolved credentials only for the matching origin without persisting them', async () => {
  const secret = 'session=private-fixture';
  const fetcher = jest.fn(async (url: string | URL | Request, _init?: RequestInit) => ({
    ok: true, url: String(url), headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:5,\nsame.ts\n#EXTINF:5,\nhttps://other.test/cross.ts\n#EXT-X-ENDLIST',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/main.m3u8', offset: 0, type: 'online',
    headers: { 'user-agent': 'RuleAgent' },
    transientHeaders: { Cookie: secret, 'X-Playback-Key': 'private-key' },
  }));
  enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(fetcher.mock.calls[0][1]).toMatchObject({ headers: expect.objectContaining({ Cookie: secret }) });
  const requests = jest.mocked(FS.downloadFile).mock.calls.map(([options]) => options);
  expect(requests.find(options => options.fromUrl === 'https://cdn.test/same.ts')?.headers)
    .toMatchObject({ Cookie: secret, 'X-Playback-Key': 'private-key' });
  expect(requests.find(options => options.fromUrl === 'https://other.test/cross.ts')?.headers)
    .toEqual({ 'user-agent': 'RuleAgent' });
  expect(JSON.stringify(useDownloadStore.getState().tasks)).not.toContain(secret);
  expect(storage.getString('kazumi-downloads')).not.toContain(secret);
  expect(storage.getString('kazumi-downloads')).not.toContain('private-key');
  expect(JSON.stringify([...mockFiles])).not.toContain(secret);
  expect(JSON.stringify([...mockFiles])).not.toContain('private-key');
});

it('does not forward resolved credentials to a cross-origin nested playlist', async () => {
  const fetcher = jest.fn(async (url: string | URL | Request, _init?: RequestInit) => ({
    ok: true, url: String(url), headers: { get: () => null },
    text: async () => String(url).includes('master.m3u8')
      ? '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nhttps://other.test/variant.m3u8'
      : '#EXTM3U\n#EXTINF:5,\npart.ts\n#EXT-X-ENDLIST',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/master.m3u8', offset: 0, type: 'online',
    headers: { 'user-agent': 'RuleAgent' }, transientHeaders: { Cookie: 'session=private' },
  }));
  enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  const cross = fetcher.mock.calls.find(([url]) => String(url) === 'https://other.test/variant.m3u8');
  expect(cross?.[1]?.headers).toEqual({ 'user-agent': 'RuleAgent' });
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0].headers).toEqual({ 'user-agent': 'RuleAgent' });
});

it('keeps in-memory resolved credentials across pause and resume', async () => {
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/video.mp4', offset: 0, type: 'online',
    headers: { 'user-agent': 'RuleAgent' },
    transientHeaders: { Cookie: 'session=resume' },
  }));
  mockGate = () => {};
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1 && mockGate !== null);
  const release = mockGate!;
  pauseDownload(id);
  resumeDownload(id);
  mockGate = null;
  release();
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(jest.mocked(FS.downloadFile).mock.calls).toHaveLength(2);
  expect(jest.mocked(FS.downloadFile).mock.calls[1][0].headers).toMatchObject({ Cookie: 'session=resume' });
  expect(JSON.stringify(useDownloadStore.getState().tasks)).not.toContain('session=resume');
});

it('keeps verified cookies but honors updated rule UA and referer on resume', async () => {
  let rule = { userAgent: 'OldAgent', referer: 'https://old.test/', adBlocker: false };
  configureDownloadRuleProvider(() => rule);
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/video.mp4', offset: 0, type: 'online',
    headers: { 'user-agent': 'OldAgent', referer: 'https://old.test/' },
    transientHeaders: { Cookie: 'session=resume', 'User-Agent': 'OldAgent', Referer: 'https://old.test/' },
  }));
  mockGate = () => {};
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1 && mockGate !== null);
  const release = mockGate!;
  rule = { userAgent: 'NewAgent', referer: 'https://new.test/', adBlocker: false };
  pauseDownload(id);
  resumeDownload(id);
  mockGate = null;
  release();
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  const headers = new Headers(jest.mocked(FS.downloadFile).mock.calls[1][0].headers);
  expect(headers.get('cookie')).toBe('session=resume');
  expect(headers.get('user-agent')).toBe('NewAgent');
  expect(headers.get('referer')).toBe('https://new.test/');
});

it('retains script-provided media headers on pause and resume without persisting them', async () => {
  configureDownloadRuleProvider(() => ({
    userAgent:'FallbackAgent',referer:'https://fallback.test/',adBlocker:false,
    scriptSource:{format:'drpy3',code:'fixture'},
  }));
  configureDownloadResolver(async () => ({
    url:'https://cdn.test/video.mp4',offset:0,type:'online',
    headers:{'user-agent':'FallbackAgent',referer:'https://fallback.test/'},
    transientHeaders:{'User-Agent':'ScriptAgent',Referer:'https://script.test/','X-Token':'private-fixture'},
  }));
  mockGate = () => {};
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl:'opaque', roadIndex:1, scriptPlayFlags:['A','B'] });
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1 && mockGate !== null);
  const release = mockGate!;
  pauseDownload(id);
  resumeDownload(id);
  mockGate = null;
  release();
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  const headers = new Headers(jest.mocked(FS.downloadFile).mock.calls[1][0].headers);
  expect(headers.get('user-agent')).toBe('ScriptAgent');
  expect(headers.get('referer')).toBe('https://script.test/');
  expect(headers.get('x-token')).toBe('private-fixture');
  expect(useDownloadStore.getState().tasks[0].scriptPlayFlags).toEqual(['A','B']);
  expect(JSON.stringify(useDownloadStore.getState().tasks)).not.toContain('private-fixture');
});

it('re-resolves a persisted paused episode if its in-memory credentials were lost', async () => {
  const resolve = jest.fn(async () => ({
    url: 'https://cdn.test/fresh.mp4', offset: 0, type: 'online' as const,
    headers: { 'user-agent': 'RuleAgent' }, transientHeaders: { Cookie: 'session=fresh' },
  }));
  configureDownloadResolver(resolve);
  useDownloadStore.setState({ tasks: [{
    ...input, id: '42:rule:0', episodePageUrl: 'https://example.com/episode',
    url: 'https://cdn.test/stale.mp4', needsResolvedHeaders: true,
    state: 'paused', progress: 0, bytes: 0, createdAt: 1,
  }] });
  resumeDownload('42:rule:0');
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0]).toMatchObject({
    fromUrl: 'https://cdn.test/fresh.mp4', headers: expect.objectContaining({ Cookie: 'session=fresh' }),
  });
  expect(JSON.stringify(useDownloadStore.getState().tasks)).not.toContain('session=fresh');
});

it('keeps saved script line flags when a resumed task must resolve its media again', async () => {
  configureDownloadRuleProvider(() => ({userAgent:'',referer:'',adBlocker:false,
    scriptSource:{format:'drpy3',code:'fixture'}}));
  const resolve = jest.fn(async () => ({
    url:'https://cdn.test/fresh.mp4',offset:0,type:'online' as const,
    headers:{},transientHeaders:{'X-Token':'fresh'},
  }));
  configureDownloadResolver(resolve);
  useDownloadStore.setState({tasks:[{
    ...input,id:'42:rule:0',episodePageUrl:'opaque$id',roadIndex:1,scriptPlayFlags:['A','B'],
    url:'https://cdn.test/stale.mp4',needsResolvedHeaders:true,
    state:'paused',progress:0,bytes:0,createdAt:1,
  }]});
  resumeDownload('42:rule:0');
  await until(() => ['complete','failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledWith(expect.objectContaining({
    episodePageUrl:'opaque$id',roadIndex:1,scriptPlayFlags:['A','B'],
  }),expect.any(AbortSignal));
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0].headers).toMatchObject({'X-Token':'fresh'});
});

it('repairs and retries an older failed script task when the same episode is re-added', async () => {
  configureDownloadRuleProvider(() => ({userAgent:'',referer:'',adBlocker:false,
    scriptSource:{format:'drpy3',code:'fixture'}}));
  const resolve = jest.fn(async () => ({
    url:'https://cdn.test/fresh.mp4',offset:0,type:'online' as const,headers:{},
  }));
  configureDownloadResolver(resolve);
  useDownloadStore.setState({tasks:[{
    ...input,id:'42:rule:0',episodePageUrl:'opaque$id',roadIndex:0,
    url:'',state:'failed',error:'脚本下载缺少线路信息',progress:0,bytes:0,createdAt:1,
  }]});
  const id = enqueueEpisodeDownload({
    bangumi:input.bangumi,pluginName:'rule',episodeIndex:0,episodeName:'第1集',
    episodePageUrl:'opaque$id',roadIndex:1,scriptPlayFlags:['A','B'],
  });
  expect(id).toBe('42:rule:0');
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(resolve).toHaveBeenCalledWith(expect.objectContaining({roadIndex:1,scriptPlayFlags:['A','B']}),expect.any(AbortSignal));
  expect(useDownloadStore.getState().tasks).toHaveLength(1);
});

it('re-resolves an expired media URL after HTTP 403 and downloads with refreshed credentials', async () => {
  const resolve = jest.fn()
    .mockResolvedValueOnce({ url: 'https://cdn.test/expired.mp4', offset: 0, type: 'online',
      headers: { 'user-agent': 'RuleAgent' }, transientHeaders: { Cookie: 'session=old' } })
    .mockResolvedValueOnce({ url: 'https://cdn.test/fresh.mp4', offset: 0, type: 'online',
      headers: { 'user-agent': 'RuleAgent' }, transientHeaders: { Cookie: 'session=new' } });
  configureDownloadResolver(resolve);
  const fetcher = jest.fn(async (url: string | URL | Request) => ({
    ok: !String(url).includes('expired'), status: String(url).includes('expired') ? 403 : 200,
    url: String(url), headers: { get: () => null }, text: async () => 'video bytes',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  expect(useDownloadStore.getState().tasks[0].error).toContain('403');
  expect(useDownloadStore.getState().tasks[0].errorStatus).toBe(403);
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0]).toMatchObject({
    fromUrl: 'https://cdn.test/fresh.mp4', headers: expect.objectContaining({ Cookie: 'session=new' }),
  });
});

it('re-resolves a stale URL without transient headers without re-requesting danmaku', async () => {
  const resolve = jest.fn()
    .mockResolvedValueOnce({ url: 'https://cdn.test/expired.mp4', offset: 0, type: 'online' })
    .mockResolvedValueOnce({ url: 'https://cdn.test/fresh.mp4', offset: 0, type: 'online' });
  configureDownloadResolver(resolve);
  globalThis.fetch = jest.fn(async (url: string | URL | Request) => ({
    ok: !String(url).includes('expired'), status: String(url).includes('expired') ? 404 : 200,
    url: String(url), headers: { get: () => null }, text: async () => 'video bytes',
  })) as unknown as typeof fetch;
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  await until(() => jest.mocked(matchDanmaku).mock.calls.length === 1);
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(matchDanmaku).toHaveBeenCalledTimes(1);
});

it.each([401, 403, 404, 410])('re-resolves legacy HTTP %i failure records without a stored status', async status => {
  const resolve = jest.fn(async () => ({ url: 'https://cdn.test/new.mp4', offset: 0, type: 'online' as const }));
  configureDownloadResolver(resolve);
  useDownloadStore.setState({ tasks: [{ ...input, id: '42:rule:0',
    episodePageUrl: 'https://example.com/episode', state: 'failed', error: `Error: 读取清单失败 HTTP ${status}`,
    progress: 0, bytes: 0, createdAt: 1,
  }] });
  resumeDownload('42:rule:0');
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(1);
});

it('retries a temporary HTTP 503 with the existing resolved URL', async () => {
  const resolve = jest.fn(async () => ({ url: 'https://cdn.test/video.mp4', offset: 0, type: 'online' as const,
    headers: { 'user-agent': 'RuleAgent' }, transientHeaders: { Cookie: 'session=valid' } }));
  configureDownloadResolver(resolve);
  const fetcher = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers(), text: async () => '' })
    .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), text: async () => 'video bytes' });
  globalThis.fetch = fetcher as unknown as typeof fetch;
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0].headers).toMatchObject({ Cookie: 'session=valid' });
});

it('re-resolves after an authenticated byte-range fragment returns HTTP 403', async () => {
  const resolve = jest.fn()
    .mockResolvedValueOnce({ url: 'https://cdn.test/old.m3u8', offset: 0, type: 'online',
      transientHeaders: { Cookie: 'old=1' } })
    .mockResolvedValueOnce({ url: 'https://cdn.test/new.m3u8', offset: 0, type: 'online',
      transientHeaders: { Cookie: 'new=1' } });
  configureDownloadResolver(resolve);
  globalThis.fetch = jest.fn(async (url: string | URL | Request) => ({
    ok: true, status: 200, url: String(url), headers: { get: () => null },
    text: async () => '#EXTM3U\n#EXTINF:5,\n#EXT-X-BYTERANGE:4@0\nmedia.mp4\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  jest.mocked(FS.downloadFile)
    .mockImplementationOnce(() => ({ jobId: ++mockJob, promise: Promise.resolve({ jobId: mockJob, statusCode: 403, bytesWritten: 0, headers: {} }) }))
    .mockImplementationOnce(options => {
      mockFiles.set(options.toFile, 'data');
      return { jobId: ++mockJob, promise: Promise.resolve({ jobId: mockJob, statusCode: 206, bytesWritten: 4, headers: { 'content-range': 'bytes 0-3/4' } }) };
    });
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  expect(useDownloadStore.getState().tasks[0].errorStatus).toBe(403);
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(jest.mocked(FS.downloadFile).mock.calls[1][0].headers).toMatchObject({ Cookie: 'new=1', Range: 'bytes=0-3' });
});

it('retries direct media without a page URL without invoking the resolver', async () => {
  const resolve = jest.fn();
  configureDownloadResolver(resolve);
  const fetcher = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 403, headers: new Headers(), text: async () => '' })
    .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), text: async () => 'video bytes' });
  globalThis.fetch = fetcher as unknown as typeof fetch;
  const id = enqueueDownload(input);
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  resumeDownload(id);
  await until(() => ['complete', 'failed'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''));
  expect(useDownloadStore.getState().tasks[0].state).toBe('complete');
  expect(resolve).not.toHaveBeenCalled();
});
it.each(['exact threshold', 'unavailable sentinel', 'native error'])(
  'continues when storage permits download or is unknown: %s',
  async mode => {
    if (mode === 'native error') {
      jest.mocked(FS.getFSInfo).mockRejectedValueOnce(Error('unavailable'));
    } else {
      const freeSpace = mode === 'exact threshold' ? 100 * 1024 * 1024 : -1;
      jest.mocked(FS.getFSInfo).mockResolvedValueOnce({
        freeSpace, totalSpace: 2e9, freeSpaceEx: freeSpace, totalSpaceEx: 2e9,
      });
    }
    enqueueDownload(input);
    await until(() =>
      ['failed', 'complete'].includes(useDownloadStore.getState().tasks[0]?.state ?? ''),
    );
    expect(useDownloadStore.getState().tasks[0]?.state).toBe('complete');
    expect(FS.downloadFile).toHaveBeenCalledTimes(1);
  },
);
it('resolves queued episode pages with isolated media headers and skips an already-recorded page URL', async () => {
  const resolve = jest.fn(async () => ({
    url: 'https://cdn.test/resolved.mp4',
    headers: { 'X-Test': 'media' },
    offset: 0,
    type: 'online' as const,
  }));
  configureDownloadResolver(resolve);
  const id = enqueueEpisodeDownload({
    ...input,
    episodePageUrl: 'https://example.com/episode/1',
  });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0]).toMatchObject({
    fromUrl: 'https://cdn.test/resolved.mp4',
    headers: { 'X-Test': 'media' },
  });
  expect(
    enqueueEpisodeDownload({
      ...input,
      episodeIndex: 4,
      episodePageUrl: 'https://example.com/episode/1',
    }),
  ).toBe(id);
  expect(useDownloadStore.getState().tasks).toHaveLength(1);
});

it('does not add a direct download when another episode already owns the same page URL', async () => {
  const first = enqueueDownload({ ...input, episodePageUrl: 'https://example.com/shared' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  const second = enqueueDownload({
    ...input, episodeIndex: 1, roadIndex: 1,
    url: 'https://example.com/other.mp4', episodePageUrl: 'https://example.com/shared',
  });
  expect(second).toBe(first);
  expect(useDownloadStore.getState().tasks).toHaveLength(1);
  expect(FS.downloadFile).toHaveBeenCalledTimes(1);
});

it('keeps the same page URL independent across sources and ignores empty page URLs for deduplication', async () => {
  const first = enqueueDownload({ ...input, episodePageUrl: 'https://example.com/shared' });
  const otherSource = enqueueDownload({ ...input, pluginName: 'other', episodePageUrl: 'https://example.com/shared' });
  const emptyOne = enqueueDownload({ ...input, episodeIndex: 1, episodePageUrl: '' });
  const emptyTwo = enqueueDownload({ ...input, episodeIndex: 2, episodePageUrl: '' });
  expect(new Set([first, otherSource, emptyOne, emptyTwo]).size).toBe(4);
  await until(() => useDownloadStore.getState().tasks.every(task => task.state === 'complete'));
  expect(useDownloadStore.getState().tasks).toHaveLength(4);
});

it('starts resolving the next episode while the transfer slot is occupied', async () => {
  useSettingsStore.getState().set('downloadParallelEpisodes', 1);
  const resolve = jest.fn(async () => ({
    url: 'https://cdn.test/video.mp4', headers: {}, offset: 0, type: 'online' as const,
  }));
  configureDownloadResolver(resolve);
  mockGate = () => {};
  enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/one' });
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1);
  const releaseFirst = mockGate!;
  try {
    enqueueEpisodeDownload({
      ...input, episodeIndex: 1, episodePageUrl: 'https://example.com/two',
    });
    await until(() => resolve.mock.calls.length === 2);
    const second = useDownloadStore.getState().tasks.find(t => t.episodeIndex === 1);
    expect(second).toMatchObject({ url: 'https://cdn.test/video.mp4', state: 'queued' });
    expect(FS.downloadFile).toHaveBeenCalledTimes(1);
  } finally {
    mockGate = null;
    releaseFirst();
    await until(() => useDownloadStore.getState().tasks.every(t => t.state === 'complete'));
  }
});

it.each([
  { force: false, rule: true },
  { force: true, rule: false },
])('starts a resolved priority download above the limit with current filter settings: $force / $rule', async ({ force, rule }) => {
  useSettingsStore.getState().set('downloadParallelEpisodes', 1);
  useSettingsStore.getState().set('forceAdBlocker', force);
  configureDownloadRuleProvider(() => ({
    userAgent: 'Priority-Agent', referer: 'https://priority.test/', adBlocker: rule,
  }));
  mockGate = () => {};
  enqueueDownload(input);
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1);
  const releaseFirst = mockGate!;
  let releaseSecond: (() => void) | null = null;
  try {
    const second = enqueueDownload({ ...input, episodeIndex: 1, url: 'https://example.com/b.mp4' });
    expect(useDownloadStore.getState().tasks.find(t => t.id === second)?.state).toBe('queued');
    priorityDownload(second);
    await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 2);
    releaseSecond = mockGate;
    expect(useDownloadStore.getState().tasks.find(t => t.id === second)).toMatchObject({
      state: 'downloading', adBlocker: true,
      headers: { 'user-agent': 'Priority-Agent', referer: 'https://priority.test/' },
    });
    expect(jest.mocked(FS.downloadFile).mock.calls[1][0].headers).toEqual({
      'user-agent': 'Priority-Agent', referer: 'https://priority.test/',
    });
  } finally {
    mockGate = null;
    releaseFirst();
    releaseSecond?.();
    await until(() => useDownloadStore.getState().tasks.every(t => t.state === 'complete'));
  }
});

it('applies forced filtering to direct-media download tasks', async () => {
  useSettingsStore.getState().set('forceAdBlocker', true);
  enqueueDownload({ ...input, adBlocker: false });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(useDownloadStore.getState().tasks[0].adBlocker).toBe(true);
});

it('keeps waiting source resolutions in insertion order and respects the resolver limit', async () => {
  useSettingsStore.getState().set('downloadParallelEpisodes', 1);
  const pending = new Map<string, () => void>();
  const calls: string[] = [];
  let cleanup = false;
  configureDownloadResolver(task => {
    const page = task.episodePageUrl!;
    calls.push(page);
    return new Promise(resolve => {
      const finish = () => resolve({ url: `https://cdn.test/${task.episodeIndex}.mp4`, offset: 0, type: 'online' });
      if (cleanup) finish();
      else pending.set(page, finish);
    });
  });
  try {
    for (let episodeIndex = 0; episodeIndex < 3; episodeIndex++)
      enqueueEpisodeDownload({
        ...input, episodeIndex, episodePageUrl: `https://example.com/${episodeIndex}`,
      });
    expect(calls).toEqual(['https://example.com/0']);
    expect(useDownloadStore.getState().tasks.find(t => t.episodeIndex === 1)?.state).toBe('resolving');
    expect(useDownloadStore.getState().tasks.find(t => t.episodeIndex === 2)?.state).toBe('resolving');
    pending.get('https://example.com/0')!();
    await until(() => calls.length === 2);
    expect(calls[1]).toBe('https://example.com/1');
    pending.get('https://example.com/1')!();
    await until(() => calls.length === 3);
    expect(calls[2]).toBe('https://example.com/2');
    pending.get('https://example.com/2')!();
    await until(() => useDownloadStore.getState().tasks.every(t => t.state === 'complete'));
  } finally {
    cleanup = true;
    for (const finish of pending.values()) finish();
    await until(() => useDownloadStore.getState().tasks.every(t => t.state === 'complete'));
  }
});

it('removes a paused waiting resolution and requeues it on resume', async () => {
  useSettingsStore.getState().set('downloadParallelEpisodes', 1);
  let release!: (source: { url: string; offset: number; type: 'online' }) => void;
  const resolve = jest.fn()
    .mockImplementationOnce(() => new Promise(done => { release = done; }))
    .mockResolvedValue({ url: 'https://cdn.test/second.mp4', offset: 0, type: 'online' });
  configureDownloadResolver(resolve);
  try {
    enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/one' });
    const second = enqueueEpisodeDownload({
      ...input, episodeIndex: 1, episodePageUrl: 'https://example.com/two',
    });
    pauseDownload(second);
    release({ url: 'https://cdn.test/first.mp4', offset: 0, type: 'online' });
    await until(() => useDownloadStore.getState().tasks.find(t => t.episodeIndex === 0)?.state === 'complete');
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(useDownloadStore.getState().tasks.find(t => t.id === second)?.state).toBe('paused');
    resumeDownload(second);
    await until(() => useDownloadStore.getState().tasks.find(t => t.id === second)?.state === 'complete');
    expect(resolve).toHaveBeenCalledTimes(2);
  } finally {
    release?.({ url: 'https://cdn.test/first.mp4', offset: 0, type: 'online' });
  }
});
it('pauses a pending resolution and allows immediate resume after that resolver acknowledges cancellation', async () => {
  let calls = 0;
  configureDownloadResolver((_task, signal) =>
    ++calls === 1
      ? new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(Error('cancelled')), {
            once: true,
          }),
        )
      : Promise.resolve({
          url: 'https://cdn.test/ready.mp4',
          offset: 0,
          type: 'online',
        }),
  );
  const id = enqueueEpisodeDownload({
    ...input,
    episodePageUrl: 'https://example.com/episode/1',
  });
  await until(
    () => useDownloadStore.getState().tasks[0]?.state === 'resolving',
  );
  pauseDownload(id);
  resumeDownload(id);
  expect(useDownloadStore.getState().tasks[0]?.state).toBe('resolving');
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(calls).toBe(2);
  expect(FS.downloadFile).toHaveBeenCalledTimes(1);
});

it('ignores a cancelled resolver result before resuming the episode', async () => {
  let finishOld!: (source: { url: string; offset: number; type: 'online' }) => void;
  const resolve = jest.fn()
    .mockImplementationOnce(() => new Promise(done => { finishOld = done; }))
    .mockResolvedValue({ url: 'https://cdn.test/new.mp4', offset: 0, type: 'online' });
  configureDownloadResolver(resolve);
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  pauseDownload(id);
  resumeDownload(id);
  finishOld({ url: 'https://cdn.test/old.mp4', offset: 0, type: 'online' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(jest.mocked(FS.downloadFile).mock.calls[0][0].fromUrl).toBe('https://cdn.test/new.mp4');
});

it('does not signal cancellation after successful source resolution', async () => {
  const aborted = jest.fn();
  configureDownloadResolver(async (_task, signal) => {
    signal.addEventListener('abort', aborted);
    return { url: 'https://cdn.test/video.mp4', offset: 0, type: 'online' };
  });
  enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(aborted).not.toHaveBeenCalled();
});

it('deletes a resolving task after cancellation without starting a transfer', async () => {
  configureDownloadResolver((_task, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(Error('cancelled')), { once: true });
  }));
  const id = enqueueEpisodeDownload({ ...input, episodePageUrl: 'https://example.com/episode' });
  await deleteDownload(id);
  expect(useDownloadStore.getState().tasks).toEqual([]);
  expect(FS.downloadFile).not.toHaveBeenCalled();
});

it('pauses then immediately resumes after the active native job settles, and deletes the finished file', async () => {
  mockGate = () => {};
  const id = enqueueDownload(input);
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1);
  pauseDownload(id);
  resumeDownload(id);
  expect(useDownloadStore.getState().tasks[0].state).toBe('queued');
  const release = mockGate!;
  mockGate = null;
  release();
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(FS.stopDownload).toHaveBeenCalled();
  expect(FS.downloadFile).toHaveBeenCalledTimes(2);
  const uri = useDownloadStore.getState().tasks[0].localUri;
  expect(uri).toMatch(/^file:\/\/\/docs\//);
  await deleteDownload(id);
  expect(useDownloadStore.getState().tasks).toEqual([]);
  expect([...mockFiles.keys()].some(k => k.endsWith('video.mp4'))).toBe(false);
});

it('refreshes current rule headers and ad blocking when a resolved task is retried', async () => {
  let rule = { userAgent: 'Old-Agent', referer: 'https://old.test/', adBlocker: false };
  configureDownloadRuleProvider(() => rule);
  mockGate = () => {};
  const id = enqueueDownload(input);
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1);
  const release = mockGate!;
  rule = { userAgent: 'New-Agent', referer: 'https://new.test/', adBlocker: true };
  useDownloadStore.setState(state => ({
    tasks: state.tasks.map(task => task.id === id ? { ...task, progress: 0.6, downloadedSegments: 3 } : task),
  }));
  pauseDownload(id);
  resumeDownload(id);
  try {
    expect(useDownloadStore.getState().tasks[0]).toMatchObject({
      headers: { 'user-agent': 'New-Agent', referer: 'https://new.test/' },
      adBlocker: true, progress: 0, downloadedSegments: 0,
    });
  } finally {
    mockGate = null;
    release();
    await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  }
  expect(jest.mocked(FS.downloadFile).mock.calls[1][0].headers).toEqual({
    'user-agent': 'New-Agent', referer: 'https://new.test/',
  });
});

it('selects a fresh UA and drops stale headers when retrying a rule without a UA or Referer', async () => {
  const random = jest.spyOn(require('@/collector/http/headers'), 'getRandomUserAgent')
    .mockReturnValue('Fresh-Agent');
  configureDownloadRuleProvider(() => ({ userAgent: '', referer: '', adBlocker: false }));
  useDownloadStore.setState({ tasks: [{
    ...input, id: '42:rule:0', state: 'paused', progress: 0, bytes: 0, createdAt: 1,
    headers: { Cookie: 'stale=fixture' },
  }] });
  try {
    resumeDownload('42:rule:0');
    await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
    expect(jest.mocked(FS.downloadFile).mock.calls[0][0].headers).toEqual({
      'user-agent': 'Fresh-Agent',
    });
    expect(random).toHaveBeenCalledTimes(1);
  } finally {
    random.mockRestore();
  }
});

it.each(['paused', 'queued'] as const)(
  'fails a %s resolved task if its source rule was removed',
  async state => {
    configureDownloadRuleProvider(() => undefined);
    useDownloadStore.setState({ tasks: [{
      ...input, id: '42:rule:0', state, progress: 0.5, bytes: 0, createdAt: 1,
    }] });
    if (state === 'paused') resumeDownload('42:rule:0');
    else priorityDownload('42:rule:0');
    expect(useDownloadStore.getState().tasks[0]).toMatchObject({
      state: 'failed', error: '找不到插件 rule',
    });
    expect(FS.downloadFile).not.toHaveBeenCalled();
  },
);

it('fails an unresolved retry immediately when its rule was removed', () => {
  configureDownloadRuleProvider(() => undefined);
  const resolve = jest.fn();
  configureDownloadResolver(resolve);
  useDownloadStore.setState({ tasks: [{
    ...input, id: '42:rule:0', url: '', episodePageUrl: 'https://example.com/episode',
    state: 'paused', progress: 0, bytes: 0, createdAt: 1,
  }] });
  resumeDownload('42:rule:0');
  expect(useDownloadStore.getState().tasks[0]).toMatchObject({
    state: 'failed', error: '找不到插件 rule',
  });
  expect(resolve).not.toHaveBeenCalled();
});
it('does not reuse a completed segment for a changed source URL when retrying', async () => {
  const id = enqueueDownload(input);
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  useDownloadStore.setState(s => ({
    tasks: s.tasks.map(t => ({ ...t, state: 'paused', localUri: undefined })),
  }));
  enqueueDownload({ ...input, url: 'https://example.com/replaced.mp4' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(FS.downloadFile).toHaveBeenCalledTimes(2);
  expect(jest.mocked(FS.downloadFile).mock.calls[1][0].fromUrl).toContain(
    'replaced.mp4',
  );
  await deleteDownload(id);
});

it('snapshots the rule ad-block setting and downloads only retained HLS resources with the source headers', async () => {
  const oldFetch = globalThis.fetch;
  const fetcher = jest.fn(async () => ({
    ok: true,
    url: 'https://cdn.test/redirect/index.m3u8',
    text: async () =>
      '#EXTM3U\n#EXTINF:5,\nad.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:100,\nmain.ts\n#EXT-X-ENDLIST',
  }));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  try {
    enqueueDownload({
      ...input,
      url: 'https://cdn.test/index.m3u8',
      adBlocker: true,
    });
    await until(
      () => useDownloadStore.getState().tasks[0]?.state === 'complete',
    );
    expect(fetcher.mock.calls[0]).toEqual([
      'https://cdn.test/index.m3u8',
      expect.objectContaining({ headers: input.headers }),
    ]);
    expect(
      jest
        .mocked(FS.downloadFile)
        .mock.calls.map(([request]) => request.fromUrl),
    ).toEqual(['https://cdn.test/redirect/main.ts']);
    expect(
      [...mockFiles.values()].some(value =>
        value.includes('#EXTINF:100.000000,'),
      ),
    ).toBe(true);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

it.each([false, true])(
  'uses the resolved rule ad-block setting instead of a stale queued value: %s',
  async adBlocker => {
    const oldFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      url: 'https://cdn.test/index.m3u8',
      text: async () => '#EXTM3U\n#EXTINF:5,\nad.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:100,\nmain.ts\n#EXT-X-ENDLIST',
    })) as unknown as typeof fetch;
    configureDownloadResolver(async () => ({
      url: 'https://cdn.test/index.m3u8', offset: 0, type: 'online', adBlocker,
    }));
    try {
      enqueueEpisodeDownload({
        ...input, adBlocker: !adBlocker, episodePageUrl: 'https://example.com/episode',
      });
      await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
      expect(useDownloadStore.getState().tasks[0].adBlocker).toBe(adBlocker);
      const urls = jest.mocked(FS.downloadFile).mock.calls.map(([request]) => request.fromUrl);
      expect(urls).toContain('https://cdn.test/main.ts');
      expect(urls.includes('https://cdn.test/ad.ts')).toBe(!adBlocker);
    } finally {
      globalThis.fetch = oldFetch;
    }
  },
);

it.each([
  { force: false, rule: false, filtered: false },
  { force: true, rule: false, filtered: true },
  { force: false, rule: true, filtered: true },
])('applies global or rule filtering after page resolution: $force / $rule', async ({ force, rule, filtered }) => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    url: 'https://cdn.test/index.m3u8',
    text: async () => '#EXTM3U\n#EXTINF:5,\nad.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:100,\nmain.ts\n#EXT-X-ENDLIST',
  })) as unknown as typeof fetch;
  useSettingsStore.getState().set('forceAdBlocker', force);
  configureDownloadResolver(async () => ({
    url: 'https://cdn.test/index.m3u8', offset: 0, type: 'online', adBlocker: rule,
  }));
  try {
    enqueueEpisodeDownload({ ...input, adBlocker: false, episodePageUrl: 'https://example.com/episode' });
    await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
    expect(useDownloadStore.getState().tasks[0].adBlocker).toBe(filtered);
    const urls = jest.mocked(FS.downloadFile).mock.calls.map(([request]) => request.fromUrl);
    expect(urls).toContain('https://cdn.test/main.ts');
    expect(urls.includes('https://cdn.test/ad.ts')).toBe(!filtered);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

it.each([false, true])('recomputes forced filtering from current settings on retry: %s', async force => {
  useSettingsStore.getState().set('forceAdBlocker', force);
  configureDownloadRuleProvider(() => ({ userAgent: 'test', referer: '', adBlocker: false }));
  const id = '42:rule:0';
  useDownloadStore.setState({ tasks: [{
    ...input, id, state: 'paused', adBlocker: !force, progress: 0, bytes: 0, createdAt: 1,
  }] });
  resumeDownload(id);
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(useDownloadStore.getState().tasks[0].adBlocker).toBe(force);
});

it.each([false, true])('uses the global setting at resolution completion: %s', async finalValue => {
  let finish!: (source: { url: string; offset: number; type: 'online'; adBlocker: boolean }) => void;
  configureDownloadResolver(() => new Promise(resolve => { finish = resolve; }));
  useSettingsStore.getState().set('forceAdBlocker', !finalValue);
  enqueueEpisodeDownload({ ...input, adBlocker: false, episodePageUrl: 'https://example.com/episode' });
  await until(() => Boolean(finish));
  useSettingsStore.getState().set('forceAdBlocker', finalValue);
  finish({ url: 'https://cdn.test/video.mp4', offset: 0, type: 'online', adBlocker: false });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(useDownloadStore.getState().tasks[0].adBlocker).toBe(finalValue);
});

// Missing download-start fetch must fail these real-manager cache assertions.
it('downloads raw danmaku without a previous player cache and retains the mapped int64 ID', async () => {
  enqueueDownload({ ...input, episodeIndex: 6, episodeName: '第99集' });
  await until(() =>
    [...mockFiles.keys()].some(path => path.endsWith('/danmaku.json')),
  );
  const [path, json] = [...mockFiles].find(([p]) =>
    p.endsWith('/danmaku.json'),
  )!;
  expect(path).toBe('/docs/kazumi-htyf/downloads/42%3Arule%3A6/danmaku.json');
  expect(json).toBe(
    '{"danDanBangumiID":9007199254740993,"danmakus":[{"m":"","p":"1.9,9,1,0"}]}',
  );
  expect(matchDanmaku).toHaveBeenCalledWith(42, 7, expect.any(Function));
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
});
it('never overwrites newly fetched download comments with an old subject player cache', async () => {
  storage.set('download151-old', '[{"m":"stale","p":"0,1,16777215,0"}]');
  enqueueDownload({ ...input, danmakuKey: 'download151-old' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  await until(() =>
    [...mockFiles.values()].some(json => json.includes('9007199254740993')),
  );
  const json = [...mockFiles].find(([p]) => p.endsWith('/danmaku.json'))?.[1];
  expect(json).toBe(
    '{"danDanBangumiID":9007199254740993,"danmakus":[{"m":"","p":"1.9,9,1,0"}]}',
  );
});
it('finishes media while comments are pending and writes them after completion even if the setting changes', async () => {
  let release!: (entries: DanmakuEntry[]) => void;
  jest.mocked(matchDanmaku).mockImplementation((_s, _e, mapped) => {
    mapped?.(77);
    return new Promise(resolve => {
      release = resolve;
    });
  });
  enqueueDownload(input);
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  await until(() => Boolean(release));
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
  useSettingsStore.getState().set('downloadDanmaku', false);
  release([{ time: 2, type: 1, color: '#ffffff', text: 'late', source: '0' }]);
  await until(() =>
    [...mockFiles.keys()].some(p => p.endsWith('/danmaku.json')),
  );
  expect([...mockFiles.values()]).toContain(
    '{"danDanBangumiID":77,"danmakus":[{"m":"late","p":"2.0,1,16777215,0"}]}',
  );
});
it('uses the setting after resolution and does not fetch before a pending resolver succeeds', async () => {
  let release!: (source: {
    url: string;
    type: 'online';
    offset: number;
  }) => void;
  configureDownloadResolver(
    () =>
      new Promise(resolve => {
        release = resolve;
      }),
  );
  useSettingsStore.getState().set('downloadDanmaku', false);
  enqueueEpisodeDownload({
    ...input,
    episodePageUrl: 'https://example.com/episode/1',
  });
  expect(matchDanmaku).not.toHaveBeenCalled();
  useSettingsStore.getState().set('downloadDanmaku', true);
  release({ url: input.url, type: 'online', offset: 0 });
  await until(() =>
    [...mockFiles.keys()].some(p => p.endsWith('/danmaku.json')),
  );
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
});
it('skips download comments when disabled at resolution without copying a stale player cache', async () => {
  useSettingsStore.getState().set('downloadDanmaku', false);
  storage.set('download151-old', '[{"m":"stale","p":"0,1,16777215,0"}]');
  enqueueDownload({ ...input, danmakuKey: 'download151-old' });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(matchDanmaku).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
});
it('keeps a completed video when the independent comment request fails', async () => {
  jest.mocked(matchDanmaku).mockRejectedValue(Error('danmaku unavailable'));
  enqueueDownload(input);
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect([...mockFiles.keys()].some(p => p.endsWith('/video.mp4'))).toBe(true);
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
});

it('waits for a persisted original directory instead of guessing readiness from the task ID', async () => {
  jest.useFakeTimers({ now: 0 });
  let release!: () => void;
  jest.mocked(FS.mkdir).mockImplementationOnce(async path => {
    await new Promise<void>(resolve => {
      release = resolve;
    });
    mockFiles.set(path, '');
  });
  enqueueDownload(input);
  await jest.advanceTimersByTimeAsync(0);
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
  expect(
    useDownloadStore.getState().tasks[0].downloadDirectory,
  ).toBeUndefined();
  release();
  await jest.advanceTimersByTimeAsync(2999);
  expect(useDownloadStore.getState().tasks[0]).toMatchObject({
    state: 'complete',
    downloadDirectory: '/docs/kazumi-htyf/downloads/42%3Arule%3A0',
  });
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
  await jest.advanceTimersByTimeAsync(1);
  expect([...mockFiles.values()]).toContain(
    '{"danDanBangumiID":9007199254740993,"danmakus":[{"m":"","p":"1.9,9,1,0"}]}',
  );
});
it('deletes the recorded original directory rather than a prepared playback directory or task-ID fallback', async () => {
  useDownloadStore.setState({
    tasks: [
      {
        ...input,
        id: 'legacy',
        state: 'complete',
        progress: 1,
        bytes: 11,
        createdAt: 0,
        downloadDirectory: '/original',
        localPath: '/prepared/video.mp4',
      },
    ],
  });
  mockFiles.set('/original', '');
  mockFiles.set('/original/danmaku.json', 'cache');
  mockFiles.set('/prepared/video.mp4', 'temporary');
  await deleteDownload('legacy');
  expect(mockFiles.has('/original/danmaku.json')).toBe(false);
  expect(mockFiles.has('/prepared/video.mp4')).toBe(true);
  expect(useDownloadStore.getState().tasks).toEqual([]);
});
it('does not start a danmaku request after video source resolution fails', async () => {
  configureDownloadResolver(async () => {
    throw Error('no media');
  });
  enqueueEpisodeDownload({
    ...input,
    episodePageUrl: 'https://example.com/episode/1',
  });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  expect(matchDanmaku).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
});

it('resumes a legacy localUri-only download at its literal percent-encoded filesystem directory', async () => {
  useDownloadStore.setState({
    tasks: [
      {
        ...input,
        id: '42:rule:0',
        state: 'paused',
        progress: 0,
        bytes: 0,
        createdAt: 0,
        localUri: 'file:///docs/kazumi-htyf/downloads/42%3Arule%3A0/video.mp4',
      },
    ],
  });
  resumeDownload('42:rule:0');
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  expect(useDownloadStore.getState().tasks[0].localPath).toBe(
    '/docs/kazumi-htyf/downloads/42%3Arule%3A0/video.mp4',
  );
});
it('deletes the literal raw legacy localUri directory without decoding percent sequences', async () => {
  const directory = '/docs/kazumi-htyf/downloads/42%3Arule%3A0';
  useDownloadStore.setState({
    tasks: [
      {
        ...input,
        id: '42:rule:0',
        state: 'complete',
        progress: 1,
        bytes: 11,
        createdAt: 0,
        localUri: `file://${directory}/video.mp4`,
      },
    ],
  });
  mockFiles.set(directory, '');
  mockFiles.set(`${directory}/video.mp4`, 'video');
  await deleteDownload('42:rule:0');
  expect(mockFiles.has(`${directory}/video.mp4`)).toBe(false);
});
it('does not resample the comment setting or refetch on resume of an already resolved media URL', async () => {
  useSettingsStore.getState().set('downloadDanmaku', false);
  mockGate = () => {};
  const id = enqueueDownload(input);
  await until(() => jest.mocked(FS.downloadFile).mock.calls.length === 1);
  useSettingsStore.getState().set('downloadDanmaku', true);
  pauseDownload(id);
  resumeDownload(id);
  const release = mockGate!;
  mockGate = null;
  release();
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'complete');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(matchDanmaku).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
});
it('does not fetch comments when a resolver returns an empty media URL', async () => {
  configureDownloadResolver(async () => ({
    url: '',
    type: 'online',
    offset: 0,
  }));
  enqueueEpisodeDownload({
    ...input,
    episodePageUrl: 'https://example.com/episode/1',
  });
  await until(() => useDownloadStore.getState().tasks[0]?.state === 'failed');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(matchDanmaku).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].some(p => p.endsWith('/danmaku.json'))).toBe(
    false,
  );
});
