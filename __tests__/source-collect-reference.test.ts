import cases from '../test-support/source-collect/cases.json';
import results from '../test-support/source-collect/results.json';
import { parseBangumiItem, type CollectTypeValue } from '@/types/bangumi';
import {
  SourceCollectQuery,
  sourceCollectDate,
  sourceCollectMetrics,
  sourceCollectPosterMetrics,
  sourceCollectTitle,
  type CollectCategory,
  type CollectSort,
} from '@/utils/source-collect';
const round = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_k, x) =>
      typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x,
    ),
  );
test('actual Source query preserves whitespace titles, aliases, AND terms and complete sort/time/id ties', () => {
  for (const [i, row] of cases.entries())
    if (row.kind === 'query') {
      const items = row.items!.map(
        (r: {
          id: number;
          name: string;
          nameCn: string;
          aliases: string[];
          score: number | string;
          date: string;
          type: number;
          time: number;
        }) => ({
          bangumi: {
            ...parseBangumiItem({ id: r.id }),
            name: r.name,
            nameCn: r.nameCn,
            aliases: r.aliases,
            ratingScore: Number(r.score),
            airDate: r.date,
          },
          type: r.type as CollectTypeValue,
          updatedAt: r.time,
        }),
      );
      const query = new SourceCollectQuery(items, row.query!);
      const found = query.results(
        row.type as CollectCategory,
        row.sort as CollectSort,
      );
      expect({
        name: row.name,
        counts: ([null, 1, 2, 3, 4, 5] as const).map(t => query.count(t)),
        ids: found.map(x => x.bangumi.id),
        titles: found.map(sourceCollectTitle),
      }).toEqual(results[i]);
    }
});
test('Dart DateTime parsing/overflow/UTC-year/microsecond order matches Source collection dates', () => {
  for (const [i, row] of cases.entries())
    if (row.kind === 'date') {
      const d = sourceCollectDate(row.date!);
      expect({
        name: row.name,
        value: d ? { micros: String(d.micros), year: d.year } : null,
      }).toEqual(results[i]);
    }
});
test('Source paged/compact/inset/list and poster-grid expressions match exact boundaries', () => {
  for (const [i, r] of cases.entries())
    if (r.kind === 'layout')
      expect(
        round({
          name: r.name,
          ...sourceCollectMetrics(
            r.width!,
            r.height!,
            r.windowWidth!,
            r.windowHeight!,
            r.scale!,
            r.mobile,
          ),
        }),
      ).toEqual(round(results[i]));
});
test('complete Source poster metrics retain160pt and compact action stacking boundaries', () => {
  for (const [i, r] of cases.entries())
    if (r.kind === 'poster') {
      const metrics = sourceCollectPosterMetrics(
        r.width!,
        r.scale!,
        r.rating!,
        r.status!,
      );
      const m = Object.fromEntries(
        Object.entries(metrics).filter(([key]) => key !== 'footerHeight'),
      );
      expect(round({ name: r.name, ...m })).toEqual(round(results[i]));
    }
});
