import {
  filterDiscontinuityGroups,
  resolveNestedHlsMedia,
} from '@/services/hls-ad-filter';
import { planHls } from '@/services/hls';

const base = 'https://cdn.test/path/index.m3u8';
const groups = (durations: number[]) =>
  durations.map((duration, group) => ({ duration, group }));

it('matches strict Source ad thresholds and preserves every longest tied group', () => {
  expect(
    filterDiscontinuityGroups(groups([30, 100, 30])).map(s => s.group),
  ).toEqual([0, 1, 2]);
  expect(
    filterDiscontinuityGroups(groups([29.999, 100, 29.999])).map(s => s.group),
  ).toEqual([1]);
  expect(
    filterDiscontinuityGroups(groups([10, 9.999, 10])).map(s => s.group),
  ).toEqual([0, 2]);
  expect(filterDiscontinuityGroups(groups([20, 20])).map(s => s.group)).toEqual(
    [0, 1],
  );
  expect(
    filterDiscontinuityGroups(groups([100, 30, 100])).map(s => s.group),
  ).toEqual([0, 1, 2]);
  expect(
    filterDiscontinuityGroups(groups([100, 29.999, 100])).map(s => s.group),
  ).toEqual([0, 2]);
});

it('keeps original AES IVs, inherited init/key resources and explicit byte offsets after removing ads', () => {
  const text =
    '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:41\n#EXT-X-TARGETDURATION:99\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:6,\n#EXT-X-BYTERANGE:100@0\nmedia.mp4\n#EXT-X-DISCONTINUITY\n#EXTINF:50,\n#EXT-X-BYTERANGE:100\nmedia.mp4\n#EXTINF:50,\n#EXT-X-BYTERANGE:100\nmedia.mp4\n#EXT-X-DISCONTINUITY\n#EXT-X-KEY:METHOD=AES-128,URI="ad-key.bin"\n#EXTINF:6,\nad.ts\n#EXT-X-ENDLIST';
  const plan = planHls(text, base, { adBlocker: true });
  expect(plan.resources.map(r => [r.url, r.range])).toEqual([
    ['https://cdn.test/path/key.bin', undefined],
    ['https://cdn.test/path/init.mp4', undefined],
    ['https://cdn.test/path/media.mp4', 'bytes=100-199'],
    ['https://cdn.test/path/media.mp4', 'bytes=200-299'],
  ]);
  expect(plan.text).toContain('IV=0x0000000000000000000000000000002a');
  expect(plan.text).toContain('IV=0x0000000000000000000000000000002b');
  expect(plan.text).toContain('#EXT-X-TARGETDURATION:50');
  expect(plan.text).not.toContain('ad.ts');
  expect(plan.text).not.toContain('BYTERANGE');
  expect(
    planHls(text, base).resources.some(r => r.url.endsWith('/ad.ts')),
  ).toBe(true);
});

it('expands nested relative playlists before evaluating ad groups globally', async () => {
  const load = jest.fn(async (url: string) => ({
    url: url.replace('nested/', 'redirect/'),
    text: url.endsWith('a.m3u8')
      ? '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:8\n#EXT-X-KEY:METHOD=AES-128,URI="a.key"\n#EXTINF:5,\na-ad.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:100,\na-main.ts\n#EXT-X-ENDLIST'
      : '#EXTM3U\n#EXTINF:20,\nb-ad.ts\n#EXT-X-ENDLIST',
  }));
  const expanded = await resolveNestedHlsMedia(
    '#EXTM3U\n#EXTINF:105,\nnested/a.m3u8\n#EXT-X-DISCONTINUITY\n#EXTINF:20,\nnested/b.m3u8\n#EXT-X-ENDLIST',
    base,
    load,
  );
  const plan = planHls(expanded, base, { adBlocker: true });
  expect(load).toHaveBeenCalledTimes(2);
  expect(plan.resources.map(r => r.url)).toEqual([
    'https://cdn.test/path/redirect/a.key',
    'https://cdn.test/path/redirect/a-main.ts',
  ]);
  expect(plan.text).toContain('IV=0x00000000000000000000000000000009');
});

it('rejects cyclic nested playlists and invalid implicit byte ranges', async () => {
  const cycle = '#EXTM3U\n#EXTINF:5,\nindex.m3u8\n#EXT-X-ENDLIST';
  await expect(resolveNestedHlsMedia(cycle, base, jest.fn())).rejects.toThrow(
    '循环',
  );
  expect(() =>
    planHls('#EXTM3U\n#EXT-X-BYTERANGE:10\nmedia.mp4\n#EXT-X-ENDLIST', base, {
      adBlocker: true,
    }),
  ).toThrow('前一资源');
  expect(() =>
    planHls(
      '#EXTM3U\n#EXT-X-BYTERANGE:10@0\na.mp4\nplain.ts\n#EXT-X-BYTERANGE:10\na.mp4\n#EXT-X-ENDLIST',
      base,
    ),
  ).toThrow('前一资源');
});

it('accepts finite third-party VOD without ENDLIST as Source does, and closes the local manifest', () => {
  expect(planHls('#EXTM3U\n#EXTINF:5,\na.ts', base).text).toContain(
    '#EXT-X-ENDLIST',
  );
  expect(() =>
    planHls('#EXTM3U\n#EXT-X-PLAYLIST-TYPE:EVENT\n#EXTINF:5,\na.ts', base),
  ).toThrow('直播');
});
