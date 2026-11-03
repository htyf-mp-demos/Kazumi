import {
  adaptDrpyDetail,
  adaptDrpyPlay,
  adaptDrpySearch,
} from '@/collector/script/drpy-result-adapter';

it('preserves opaque search IDs exactly, including the source-specific dollar delimiter', () => {
  expect(adaptDrpySearch('source', {
    list: [
      { vod_name: '测试番剧', vod_id: 'category$abc' },
      { vod_name: '另一部', vod_id: 'opaque://x?a=1' },
    ],
  })).toEqual({
    pluginName: 'source',
    data: [
      { name: '测试番剧', src: 'category$abc' },
      { name: '另一部', src: 'opaque://x?a=1' },
    ],
  });
  expect(adaptDrpySearch('source', {})).toEqual({ pluginName: 'source', data: [] });
});

it('accepts the JSON-string result format used by migrated drpy sources', () => {
  expect(adaptDrpySearch('source', JSON.stringify({list:[{vod_name:'番剧',vod_id:'a$b'}]})).data)
    .toEqual([{name:'番剧',src:'a$b'}]);
  expect(adaptDrpyDetail(JSON.stringify({list:[{vod_play_from:'线路',vod_play_url:'第1集$id'}]}))[0].data).toEqual(['id']);
  expect(adaptDrpyPlay(JSON.stringify({parse:0,url:'https://media.test/a.m3u8'})).candidates[0].url).toBe('https://media.test/a.m3u8');
  for (const invalid of ['not json', 'null', '[]', '"{}"']) {
    expect(() => adaptDrpySearch('source', invalid)).toThrow();
  }
});

it('preserves playback flags and the full opaque episode ID on each road', () => {
  expect(adaptDrpyDetail({ list: [{
    vod_play_from: '线路甲$$$线路乙',
    vod_play_url: '第一集$id$extra#第二集$https://example.test/v?a=1$$$正片$token',
  }] })).toEqual([
    {
      name: '线路甲', playFlag: '线路甲',
      identifier: ['第一集', '第二集'],
      data: ['id$extra', 'https://example.test/v?a=1'],
    },
    { name: '线路乙', playFlag: '线路乙', identifier: ['正片'], data: ['token'] },
  ]);
});

it('keeps direct URLs, sniff-required URLs, multiple candidates and headers distinct', () => {
  expect(adaptDrpyPlay({ parse: 0, url: 'https://example.test/a.m3u8', header: { Referer: 'https://example.test/' } }))
    .toEqual({ parse: 0, jx: 0, candidates: [{ name: '', url: 'https://example.test/a.m3u8' }], headers: { Referer: 'https://example.test/' } });
  expect(adaptDrpyPlay({ parse: 1, jx: 1, urls: ['线路一', 'https://one.test', '线路二', 'https://two.test'] }))
    .toEqual({ parse: 1, jx: 1, candidates: [{ name: '线路一', url: 'https://one.test' }, { name: '线路二', url: 'https://two.test' }], headers: {} });
});

it('retains reserved media prefixes rather than treating them as video URLs', () => {
  expect(adaptDrpyPlay({ parse: 0, url: 'novel://{"title":"x"}' }).candidates[0].url)
    .toBe('novel://{"title":"x"}');
  expect(adaptDrpyPlay({ parse: 0, url: 'music://https://example.test/a.mp3' }).candidates[0].url)
    .toBe('music://https://example.test/a.mp3');
});

it('rejects malformed play results instead of manufacturing a playable address', () => {
  expect(() => adaptDrpyPlay({ parse: 0, urls: ['线路', 'https://a', 'missing URL'] })).toThrow();
  expect(() => adaptDrpyPlay({ parse: 1, url: '' })).toThrow();
  expect(() => adaptDrpyPlay({ parse: 2, url: 'https://a' })).toThrow();
});
