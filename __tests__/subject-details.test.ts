import {
  attachSubjectMetadata,
  needsSubjectRefresh,
} from '@/services/subject-details';
import { parseBangumiItem } from '@/types/bangumi';

it('accepts Next array votes and v0 map votes without fabricating a missing distribution', () => {
  expect(
    parseBangumiItem({
      id: 1,
      rating: { count: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    }).votesCount,
  ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(
    parseBangumiItem({ id: 1, rating: { count: { '1': 3, '10': 7 } } })
      .votesCount,
  ).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0, 7]);
  expect(
    parseBangumiItem({ id: 1, rating: { total: 100 } }).votesCount,
  ).toEqual([]);
});
it('refreshes only missing source metadata and preserves the poster/title identities during attach', () => {
  const current = parseBangumiItem({
    id: 1,
    name: '列表片名',
    image: 'https://images.test/list-cover.jpg',
  });
  const incoming = parseBangumiItem({
    id: 1,
    name: '接口新片名',
    image: 'https://images.test/different-cover.jpg',
    summary: '完整简介',
    tags: [{ name: '冒险', count: 2 }],
    rating: { score: 7.5, total: 20, count: Array(10).fill(2) },
  });
  expect(needsSubjectRefresh(current)).toBe(true);
  const attached = attachSubjectMetadata(current, incoming);
  expect(attached).toMatchObject({
    name: '列表片名',
    images: current.images,
    summary: '完整简介',
    ratingScore: 7.5,
    tags: [{ name: '冒险', count: 2 }],
  });
  expect(needsSubjectRefresh(attached)).toBe(false);
  expect(needsSubjectRefresh({ ...attached, votes: 0 })).toBe(true);
  expect(needsSubjectRefresh({ ...attached, votesCount: [1] })).toBe(true);
});
