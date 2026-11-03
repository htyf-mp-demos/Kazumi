import { planHls } from '@/services/hls';
describe('offline HLS contracts', () => {
  it('rewrites relative segments, AES keys and init files to local resources', () => {
    const plan = planHls(
      '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:5,\nsegment.ts\n#EXT-X-ENDLIST',
      'https://cdn.test/path/index.m3u8',
    );
    expect(plan.resources.map(r => r.url)).toEqual([
      'https://cdn.test/path/key.bin',
      'https://cdn.test/path/init.mp4',
      'https://cdn.test/path/segment.ts',
    ]);
    expect(plan.text).toContain('URI="asset_0.bin"');
    expect(plan.text).toContain('asset_2.ts');
  });
  it('uses the source highest-bandwidth master variant and retains its audio rendition', () => {
    const plan = planHls(
      '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900,AUDIO="audio"\nhigh.m3u8',
      'https://cdn.test/master.m3u8',
    );
    expect(plan.resources.map(r => r.url)).toEqual([
      'https://cdn.test/audio.m3u8',
      'https://cdn.test/high.m3u8',
    ]);
    expect(plan.resources.every(r => r.playlist)).toBe(true);
    expect(plan.text).not.toContain('low.m3u8');
  });
  it('downloads byte ranges separately and removes byte range tags from local playback', () => {
    const plan = planHls(
      '#EXTM3U\n#EXT-X-BYTERANGE:100@0\nmovie.mp4\n#EXT-X-BYTERANGE:100\nmovie.mp4\n#EXT-X-ENDLIST',
      'https://cdn.test/index.m3u8',
    );
    expect(plan.resources.map(r => r.range)).toEqual([
      'bytes=0-99',
      'bytes=100-199',
    ]);
    expect(plan.text).not.toContain('BYTERANGE');
    expect(plan.resources).toHaveLength(2);
  });
  it('never marks live or protected media as downloadable VOD', () => {
    expect(() =>
      planHls(
        '#EXTM3U\n#EXT-X-PLAYLIST-TYPE:EVENT\n#EXTINF:5,\nx.ts',
        'https://cdn.test/index.m3u8',
      ),
    ).toThrow('直播');
    expect(() =>
      planHls(
        '#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="key"\n#EXT-X-ENDLIST',
        'https://cdn.test/index.m3u8',
      ),
    ).toThrow('DRM');
  });
  it.each([
    '#EXTM3U\n#EXT-X-ENDLIST',
    '#EXTM3U\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"',
    '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXT-X-ENDLIST',
    '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\n#EXT-X-ENDLIST',
  ])('rejects an HLS playlist without downloadable media: %s', text => {
    expect(() => planHls(text, 'https://cdn.test/index.m3u8'))
      .toThrow('M3U8 中未找到可下载的分片');
  });
});

it('removes MAP byte ranges at the first attribute without producing an invalid leading comma', () => {
  const plan = planHls(
    '#EXTM3U\n#EXT-X-MAP:BYTERANGE="4@0",URI="init.mp4"\n#EXTINF:8,\nseg.ts\n#EXT-X-ENDLIST',
    'https://video/index.m3u8',
  );
  expect(plan.text).toContain('#EXT-X-MAP:URI="asset_0.mp4"');
  expect(plan.resources[0].range).toBe('bytes=0-3');
  expect(() =>
    planHls(
      '#EXTM3U\n#EXT-X-BYTERANGE:-5@0\nseg.ts\n#EXT-X-ENDLIST',
      'https://video/index.m3u8',
    ),
  ).toThrow('byte-range');
});
