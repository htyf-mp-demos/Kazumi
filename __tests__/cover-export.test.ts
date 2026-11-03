import * as FS from '@dr.pogodin/react-native-fs';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { cachedImage } from '@/services/image-cache';
import {
  coverFileName,
  coverUrl,
  exportCoverPng,
} from '@/services/cover-export';
import { parseBangumiItem } from '@/types/bangumi';

jest.mock('@/services/image-cache', () => ({ cachedImage: jest.fn() }));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  mkdir: jest.fn(async () => {}),
  moveFile: jest.fn(async () => {}),
  unlink: jest.fn(async () => {}),
}));
afterEach(() => jest.clearAllMocks());
it('uses source code-point file naming and source cover-size preference', () => {
  expect(coverFileName(' a/b:* ', 42)).toBe('a_b__-42.png');
  expect(coverFileName('', 42)).toBe('封面-42.png');
  expect(coverFileName('🎬'.repeat(61), 42)).toBe(`${'🎬'.repeat(60)}-42.png`);
  const item = parseBangumiItem({
    id: 42,
    images: {
      large: ' ',
      common: '',
      medium: '',
      small: 'small',
      grid: 'grid',
    },
  });
  expect(coverUrl(item)).toBe('small');
});
it('normalizes the full decoded frame to PNG and releases image and context even when saving fails', async () => {
  jest.mocked(cachedImage).mockResolvedValue('file:///cache/original.webp');
  const image = {
    saveAsync: jest.fn(async () => ({ uri: 'file:///cache/export.png' })),
    release: jest.fn(),
  };
  const context = {
    renderAsync: jest.fn(async () => image),
    release: jest.fn(),
  };
  jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as any);
  const output = await exportCoverPng(
    'https://images.test/original.webp',
    '标题-42.png',
  );
  expect(ImageManipulator.manipulate).toHaveBeenCalledWith(
    'file:///cache/original.webp',
  );
  expect(image.saveAsync).toHaveBeenCalledWith({
    format: SaveFormat.PNG,
    compress: 1,
  });
  expect(FS.moveFile).toHaveBeenCalledWith(
    '/cache/export.png',
    expect.stringMatching(/\/标题-42\.png$/),
  );
  expect(image.release).toHaveBeenCalledTimes(1);
  expect(context.release).toHaveBeenCalledTimes(1);
  await output.release();
  expect(FS.unlink).toHaveBeenCalledWith(
    expect.stringContaining('/cover-export/'),
  );
  jest.mocked(FS.moveFile).mockRejectedValueOnce(new Error('disk unavailable'));
  await expect(
    exportCoverPng('https://images.test/original.webp', 'title-42.png'),
  ).rejects.toThrow('disk unavailable');
  expect(image.release).toHaveBeenCalledTimes(2);
  expect(context.release).toHaveBeenCalledTimes(2);
});
