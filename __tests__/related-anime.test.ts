import {
  parseAnimeRelations,
  resolveRelatedAnimeChain,
} from '@/services/related-anime';
import { normalizeSubjectTab } from '@/services/content-api';
const relation = (id: number, kind: string, type = 2) => ({
  id,
  type,
  relation: kind,
});
it('traverses only anime mainline directions, orders distant prequels first and terminates cycles', async () => {
  const graph: Record<number, any[]> = {
    10: [
      relation(9, '前传'),
      relation(11, '续集'),
      relation(20, '番外篇'),
      relation(10, '续集'),
      relation(99, '前传', 1),
    ],
    9: [relation(8, '前传'), relation(10, '续集')],
    11: [relation(12, '续集'), relation(9, '前传')],
    8: [relation(9, '前传')],
    12: [relation(11, '续集')],
  };
  const fetch = jest.fn(async (id: number) => graph[id] ?? []);
  expect(
    (await resolveRelatedAnimeChain(10, fetch)).map(row => row.id),
  ).toEqual([8, 9, 11, 12, 20]);
  expect(fetch.mock.calls.map(call => call[0])).toEqual([10, 9, 11, 8, 12]);
});
it('honors the shared fetch budget and rejects a failed branch instead of silently accepting partial data', async () => {
  const fetch = jest.fn(async (id: number) => [
    relation(id - 1, '前传'),
    relation(id + 1, '续集'),
  ]);
  await resolveRelatedAnimeChain(10, fetch, 12, 3);
  expect(fetch).toHaveBeenCalledTimes(3);
  await expect(
    resolveRelatedAnimeChain(10, async id => {
      if (id !== 10) throw Error('offline');
      return [relation(9, '前传')];
    }),
  ).rejects.toThrow('offline');
});
it('normalizes malformed relation rows and merges staff roles with source priority', () => {
  expect(
    parseAnimeRelations([
      null,
      { id: 'bad' },
      {
        id: '2',
        type: '2',
        name: ' A ',
        name_cn: ' ',
        images: { large: null },
        relation: '',
      },
    ]),
  ).toEqual([
    {
      id: 2,
      type: 2,
      name: 'A',
      name_cn: 'A',
      images: { large: '' },
      relation: '关联',
    },
  ]);
  expect(
    normalizeSubjectTab('characters', [
      { id: 1, relation: '客串' },
      { id: 2, relation: '主角' },
      { id: 3, relation: '配角' },
    ]).map(row => row.id),
  ).toEqual([2, 3, 1]);
  const staff = normalizeSubjectTab('persons', [
    { id: 1, name: 'A', relation: '音乐' },
    { id: 2, name: 'B', relation: '动画制作' },
    { id: 1, name: 'later ignored', relation: '导演' },
  ]);
  expect(staff).toEqual([
    {
      person: { id: 2, name: 'B', relation: '动画制作' },
      relations: ['动画制作'],
    },
    {
      person: { id: 1, name: 'A', relation: '音乐' },
      relations: ['导演', '音乐'],
    },
  ]);
});
