import { cacheDownloadDanmaku } from '@/services/download-danmaku';
import type { DanmakuEntry } from '@/utils/source-danmaku';

const entries: DanmakuEntry[] = [
  { time: -1.1, type: 9, color: '#000001', text: '', source: '0' },
  { time: -1.1, type: 9, color: '#000001', text: '', source: '0' },
];

it('writes unmerged comments to the completed episode directory and preserves the mapped int64 ID', async () => {
  const write = jest.fn();
  await cacheDownloadDanmaku({
    directory: '/completed',
    fetch: async () => ({ bangumiId: '9007199254740993', entries }),
    write,
  });
  expect(write).toHaveBeenCalledWith('/completed', entries, '9007199254740993');
});

it.each([
  { bangumiId: 0, entries },
  { bangumiId: 1, entries: [] },
])('skips unavailable comment data', async result => {
  const write = jest.fn();
  await cacheDownloadDanmaku({ directory: '/completed', fetch: async () => result, write });
  expect(write).not.toHaveBeenCalled();
});
