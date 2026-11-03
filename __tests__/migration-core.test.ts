import { createMMKV } from 'react-native-mmkv';
import { appStorage, storage } from '@/services/storage';
import {
  parseBangumiItem,
  getBangumiCover,
  parseInfoFields,
} from '@/types/bangumi';
import { buildSearchBody } from '@/services/bangumi-api';
import { parseSearchQuery } from '@/utils/search-query';
import { base64, decodeBase64 } from '@/utils/base64';
import { sha256, bytesBase64 } from '@/utils/sha256';
import { materialPalette } from '@/theme/colors';

describe('migration contracts', () => {
  it('isolates MMKV keys from the host and restores data in a recreated instance', () => {
    appStorage.setItem('test:namespace', 'saved');
    expect(createMMKV({ id: storage.id }).getString('test:namespace')).toBe(
      'saved',
    );
    expect(
      createMMKV({ id: 'another-htyf-app' }).getString('test:namespace'),
    ).toBeUndefined();
    appStorage.removeItem('test:namespace');
    expect(appStorage.getItem('test:namespace')).toBeNull();
  });
  it('parses both Next and v0 metadata, preserving rank, aliases, votes and covers', () => {
    const item = parseBangumiItem({
      id: 42,
      name: 'name',
      nameCN: '中文',
      tags: [{ name: '冒险', count: 261 }],
      airtime: { date: '2026-10-01' },
      image: 'https://example.com/cover.jpg',
      rating: { rank: 3, score: 8.5, total: 40, count: { '10': 10 } },
      infobox: [{ key: '别名', values: [{ v: 'alias' }] }],
    });
    expect(item).toMatchObject({
      nameCn: '中文',
      rank: 3,
      ratingScore: 8.5,
      votes: 40,
      airDate: '2026-10-01',
      tags: [{ name: '冒险', count: 261 }],
      aliases: ['alias'],
    });
    expect(item.votesCount?.[9]).toBe(10);
    expect(
      getBangumiCover({ ...item, images: { large: '', medium: 'medium.jpg' } }),
    ).toBe('medium.jpg');
    expect(
      parseInfoFields([{ key: '姓名', value: [{ k: '日文', v: 'なまえ' }] }]),
    ).toEqual([{ key: '姓名', value: '日文：なまえ' }]);
  });
  it('uses source filter syntax and sends anime type in the request body', () => {
    const parsed = parseSearchQuery(
      '测试 tag:治愈 season:2026Q4 score:8..10 rank:1..100 weekday:1,3',
    );
    expect(parsed.keyword).toBe('测试');
    expect(parsed.filters).toMatchObject({
      tags: ['治愈'],
      startDate: '2026-10-01',
      endDate: '2027-01-01',
      minScore: 8,
      maxScore: 10,
      minRank: 1,
      maxRank: 100,
      weekdays: [1, 3],
    });
    expect(
      buildSearchBody(parsed.keyword, parsed.filters).filter,
    ).toMatchObject({
      type: [2],
      nsfw: false,
      rating: ['>=8', '<=10'],
      rank: ['>=1', '<=100'],
    });
    expect(parseSearchQuery('id:400602').id).toBe(400602);
  });
  it.each(['中文和 emoji 🎬', 'simple', 'a/b'])(
    'round trips UTF-8 share payloads: %s',
    value => expect(decodeBase64(base64(value))).toBe(value),
  );
  it('uses known SHA-256 vectors for the provider signature', () => {
    expect(
      Array.from(sha256('abc'), b => b.toString(16).padStart(2, '0')).join(''),
    ).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(bytesBase64(sha256(''))).toBe(
      '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=',
    );
  });
  it('matches the source Material green seed and supports dark/OLED palettes', () => {
    expect(materialPalette('#4caf50', false).primary).toBe('#3b6939');
    expect(materialPalette('#4caf50', true).background).not.toBe(
      materialPalette('#4caf50', false).background,
    );
    expect(materialPalette('#4caf50', true, true).background).toBe('#000000');
  });
});
