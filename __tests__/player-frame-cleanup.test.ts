import * as FS from '@dr.pogodin/react-native-fs';
import { createVideoPlayer } from 'expo-video';
import { ImageManipulator } from 'expo-image-manipulator';
import { captureVideoFrame, releaseVideoFrame } from '@/services/video-frame';
import { saveSourcePlayerScreenshot } from '@/services/source-player-screenshot';

jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/cache', unlink: jest.fn(async () => {}),
}));
const name = '863E9E17-F433-4B04-ABB4-ACDBA5EDCAEE.png';
const path = '/cache/ImageManipulator/' + name;
const uri = 'file://' + path;

beforeEach(() => jest.clearAllMocks());

test.each(['success', 'denied', 'failed', 'stale'])('releases exported PNG after %s', async mode => {
  let current = true;
  const save = jest.fn(async () => {
    expect(FS.unlink).not.toHaveBeenCalled();
    if (mode === 'failed') throw new Error('save');
    return { isSuccess: mode === 'success' };
  });
  const toast = jest.fn();
  await saveSourcePlayerScreenshot({
    isCurrent: () => current,
    feedback: jest.fn(),
    capture: async () => {
      current = mode !== 'stale';
      return uri;
    },
    save, toast, release: releaseVideoFrame,
  });
  expect(save).toHaveBeenCalledTimes(current ? 1 : 0);
  expect(toast).toHaveBeenCalledTimes(mode === 'failed' || mode === 'denied' ? 1 : 0);
  expect(FS.unlink).toHaveBeenCalledTimes(1);
  expect(FS.unlink).toHaveBeenCalledWith(path);
});

test('never unlinks source media or paths outside the generated frame directory', async () => {
  for (const url of ['file:///album/' + name, 'file:///cache/ImageManipulator/../' + name,
    'https://example.org/' + name, 'file:///cache/ImageManipulator/still.png', uri + '/..'])
    await releaseVideoFrame(url);
  expect(FS.unlink).not.toHaveBeenCalled();
});

test('a PNG written after timeout still gets released once', async () => {
  jest.useFakeTimers();
  try {
    let finish!: (value: { uri: string }) => void;
    const pending = new Promise<{ uri: string }>(resolve => { finish = resolve; });
    const image = { saveAsync: jest.fn(() => pending), release: jest.fn() };
    const context = { renderAsync: async () => image, release: jest.fn() };
    const player = {
      replaceAsync: async () => {}, pause: jest.fn(), release: jest.fn(),
      generateThumbnailsAsync: async () => [{ release: jest.fn() }],
    };
    jest.mocked(createVideoPlayer).mockReturnValue(player as any);
    jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as any);
    const timeout = expect(captureVideoFrame('file:///movie.mp4', 9)).rejects.toThrow('视频帧导出超时');
    await jest.advanceTimersByTimeAsync(20000);
    await timeout;
    expect(image.saveAsync).toHaveBeenCalled();
    expect(FS.unlink).not.toHaveBeenCalled();
    finish({ uri });
    await jest.advanceTimersByTimeAsync(0);
    expect(FS.unlink).toHaveBeenCalledTimes(1);
    expect(FS.unlink).toHaveBeenCalledWith(path);
    expect(image.release).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test('a cache file evicted after album import does not turn success into a screenshot error', async () => {
  jest.mocked(FS.unlink).mockRejectedValueOnce(new Error('ENOENT'));
  const toast = jest.fn();
  await saveSourcePlayerScreenshot({
    isCurrent: () => true, feedback: jest.fn(), capture: async () => uri,
    save: async () => ({ isSuccess: true }), toast, release: releaseVideoFrame,
  });
  expect(FS.unlink).toHaveBeenCalledWith(path);
  expect(toast).not.toHaveBeenCalled();
});
