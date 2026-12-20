import { createVideoPlayer } from 'expo-video';
import { ImageManipulator } from 'expo-image-manipulator';
import { captureVideoFrame } from '@/services/video-frame';
import { parseBBCode, nodeText, safeWebUrl, smileUrl } from '@/utils/bbcode';
import { scheduleDanmaku, activeDanmaku } from '@/utils/danmaku-layout';

it('exports a real frame with media headers and releases all decoder/image resources', async () => {
  const frame = { release: jest.fn() };
  const image = {
    saveAsync: jest.fn(async () => ({ uri: 'file:///frame.png' })),
    release: jest.fn(),
  };
  const context = {
    renderAsync: jest.fn(async () => image),
    release: jest.fn(),
  };
  const player = {
    replaceAsync: jest.fn(async () => {}),
    pause: jest.fn(),
    generateThumbnailsAsync: jest.fn(async () => [frame]),
    release: jest.fn(),
    muted: false,
  };
  jest.mocked(createVideoPlayer).mockReturnValue(player as any);
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as any);
  expect(
    await captureVideoFrame('https://media/movie.mp4', 12, {
      Referer: 'https://site/',
    }),
  ).toBe('file:///frame.png');
  expect(player.replaceAsync).toHaveBeenCalledWith({
    uri: 'https://media/movie.mp4',
    headers: { Referer: 'https://site/' },
  });
  expect(player.generateThumbnailsAsync).toHaveBeenCalledWith(12);
  for (const value of [image, context, frame, player])
    expect(value.release).toHaveBeenCalledTimes(1);
});
it('releases the frame/context/player when PNG export fails', async () => {
  const frame = { release: jest.fn() };
  const context = {
    renderAsync: jest.fn(async () => {
      throw new Error('decoder failed');
    }),
    release: jest.fn(),
  };
  const player = {
    replaceAsync: jest.fn(async () => {}),
    pause: jest.fn(),
    generateThumbnailsAsync: jest.fn(async () => [frame]),
    release: jest.fn(),
    muted: false,
  };
  jest.mocked(createVideoPlayer).mockReturnValue(player as any);
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as any);
  await expect(captureVideoFrame('file:///movie.mp4', 0)).rejects.toThrow(
    'decoder failed',
  );
  for (const value of [context, frame, player])
    expect(value.release).toHaveBeenCalledTimes(1);
});
it('preserves nested BBCode, malformed text, and rejects script links', () => {
  const nodes = parseBBCode(
    '[quote][b]hello[/b] [mask]秘密[/mask][/quote][unclosed]x',
  );
  expect(nodes[0]).toMatchObject({
    kind: 'tag',
    tag: 'quote',
    children: [
      { kind: 'tag', tag: 'b' },
      { kind: 'text' },
      { kind: 'tag', tag: 'mask' },
    ],
  });
  expect(nodeText(nodes)).toBe('hello 秘密[unclosed]x');
  expect(nodeText(parseBBCode('a[b]unfinished'))).toBe('a[b]unfinished');
  expect(safeWebUrl('javascript:alert(1)')).toBeNull();
  expect(smileUrl('(bgm25)')).toContain('/tv/02.gif');
});
it('keeps assigned lanes stable as earlier comments expire and avoids a faster follower collision', () => {
  const entries = [
    { source: '', time: 0, type: 1, color: '#fff', text: 'a'.repeat(20) },
    { source: '', time: 0.1, type: 1, color: '#fff', text: 'b' },
    { source: '', time: 2, type: 1, color: '#fff', text: 'c'.repeat(60) },
  ];
  const scheduled = scheduleDanmaku(entries, 400, 2, 20, 8);
  expect(scheduled[0].row).toBe(0);
  expect(scheduled[1].row).toBe(1);
  expect(scheduled).toHaveLength(2);
  expect(activeDanmaku(scheduled, 8.05, 8)[0]).toMatchObject({
    row: 1,
    text: 'b',
  });
});

it('does not send commands to a released decoder after replacement times out', async () => {
  jest.useFakeTimers();
  try {
    let finishReplace!: () => void;
    const player = {
      replaceAsync: jest.fn(() => new Promise<void>(resolve => { finishReplace = resolve; })),
      pause: jest.fn(),
      generateThumbnailsAsync: jest.fn(),
      release: jest.fn(),
      muted: false,
    };
    jest.mocked(createVideoPlayer).mockReturnValue(player as any);
    const finished = expect(captureVideoFrame('file:///movie.mp4', 9))
      .rejects.toThrow('视频帧导出超时');
    await jest.advanceTimersByTimeAsync(20000);
    await finished;
    finishReplace();
    await Promise.resolve();
    expect(player.pause).not.toHaveBeenCalled();
    expect(player.generateThumbnailsAsync).not.toHaveBeenCalled();
    expect(player.release).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
