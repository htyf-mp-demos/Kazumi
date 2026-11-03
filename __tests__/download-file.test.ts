import {
  downloadFilePath,
  downloadPlaybackUri,
  localFileUri,
} from '@/services/download-file';
it('uses a real file URL for literal percent folders and keeps filesystem checks on the exact path', () => {
  const path = '/docs/42%3A本地%3A1/video #1.mp4',
    uri = localFileUri(path);
  expect(uri).toBe(
    'file:///docs/42%253A%E6%9C%AC%E5%9C%B0%253A1/video%20%231.mp4',
  );
  expect(decodeURIComponent(new URL(uri).pathname)).toBe(path);
  const legacy = { localUri: `file://${path}` };
  expect(downloadFilePath(legacy)).toBe(path);
  expect(downloadPlaybackUri(legacy)).toBe(uri);
  expect(downloadPlaybackUri({ localUri: uri, localPath: path })).toBe(uri);
});
