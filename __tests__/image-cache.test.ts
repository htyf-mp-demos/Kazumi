import * as FS from '@dr.pogodin/react-native-fs';
import {
  cachedImage,
  clearImageCache,
  imageCacheSize,
} from '@/services/image-cache';
const mockFiles = new Map<string, string>();
let mockHold = false;
let mockRelease: (() => void) | null = null;
jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  DocumentDirectoryPath: '/docs',
  exists: jest.fn(async (path: string) => mockFiles.has(path)),
  mkdir: jest.fn(async (path: string) => {
    mockFiles.set(path, '');
  }),
  readDir: jest.fn(async (path: string) =>
    [...mockFiles.entries()]
      .filter(([name]) => name.startsWith(`${path}/`))
      .map(([name, data]) => ({
        name: name.split('/').pop(),
        path: name,
        size: data.length,
        isFile: () => true,
        mtime: new Date(0),
      })),
  ),
  unlink: jest.fn(async (path: string) => {
    for (const key of mockFiles.keys())
      if (key === path || key.startsWith(`${path}/`)) mockFiles.delete(key);
  }),
  stopDownload: jest.fn(),
  moveFile: jest.fn(async (from: string, to: string) => {
    mockFiles.set(to, mockFiles.get(from) ?? '');
    mockFiles.delete(from);
  }),
  downloadFile: jest.fn((options: any) => ({
    jobId: 1,
    promise: (async () => {
      if (mockHold)
        await new Promise<void>(resolve => {
          mockRelease = resolve;
        });
      mockFiles.set(options.toFile, 'image');
      return { statusCode: 200, bytesWritten: 5 };
    })(),
  })),
}));
afterEach(() => {
  jest.clearAllMocks();
  mockFiles.clear();
  mockHold = false;
  mockRelease = null;
});
it('deduplicates images, counts cache bytes, and clears only the Kazumi directory', async () => {
  mockFiles.set('/cache/another-app/secret', 'keep');
  const a = cachedImage('https://images/a.jpg');
  const b = cachedImage('https://images/a.jpg');
  expect(await a).toBe(await b);
  expect(FS.downloadFile).toHaveBeenCalledTimes(1);
  expect(await imageCacheSize()).toBe(5);
  await clearImageCache();
  expect(await imageCacheSize()).toBe(0);
  expect(mockFiles.get('/cache/another-app/secret')).toBe('keep');
});
it('does not restore stale image files after clearing during an in-flight download', async () => {
  mockHold = true;
  const image = cachedImage('https://images/b.jpg');
  const rejected = expect(image).rejects.toThrow('图片缓存已更新');
  for (let i = 0; !mockRelease && i < 20; i++)
    await new Promise(resolve => setTimeout(resolve, 1));
  expect(mockRelease).not.toBeNull();
  await clearImageCache();
  mockRelease!();
  await rejected;
  expect(FS.stopDownload).toHaveBeenCalledWith(1);
  expect(
    [...mockFiles.keys()].some(
      key => key.endsWith('.image') || key.endsWith('.part'),
    ),
  ).toBe(false);
});
