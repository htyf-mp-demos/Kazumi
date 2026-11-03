import cases from '../test-support/source-list-sort/cases.json';
import results from '../test-support/source-list-sort/results.json';
import { sourceListSort } from '@/utils/source-list-sort';
import { sortTimelineCalendar, timelineCalendar } from '@/utils/timeline';
import { parseBangumiItem, CollectType } from '@/types/bangumi';

test.each(
  cases.map((scenario, index) => ({ ...scenario, expected: results[index] })),
)(
  '$name preserves every observed Dart order across repeated sorts',
  scenario => {
    const rows = [...scenario.rows];
    scenario.steps.forEach((step, index) => {
      sourceListSort(rows, (a, b) =>
        step === 'id'
          ? a.id - b.id
          : step === 'primary'
            ? b.primary - a.primary
            : b.secondary - a.secondary,
      );
      expect(rows.map(row => row.id)).toEqual(scenario.expected.orders[index]);
      expect(rows.every(row => scenario.rows.includes(row))).toBe(true);
    });
  },
);

test('Timeline sorts complete day lists before collection filters and leaves API input immutable', () => {
  const scenario = cases.find(row => row.name === '80/cycle')!;
  const reference = results.find(row => row.name === scenario.name)!;
  const day = scenario.rows.map(row =>
    parseBangumiItem({
      id: row.id,
      rating: { total: row.primary, score: row.secondary },
    }),
  );
  const original = [...day];
  expect(
    sortTimelineCalendar([day], 'popularity')[0].map(row => row.id),
  ).toEqual(reference.orders[0]);
  const collections = day
    .filter(row => row.id % 2 === 0)
    .map(bangumi => ({ bangumi, type: CollectType.watched, updatedAt: 0 }));
  const filtered = timelineCalendar(
    [day],
    collections,
    {
      timelineNotShowWatchedBangumis: true,
      timelineNotShowAbandonedBangumis: false,
      timelineOnlyShowWatchingBangumis: false,
    },
    'popularity',
  );
  expect(filtered[0].map(row => row.id)).toEqual(
    reference.orders[0].filter(id => id % 2 !== 0),
  );
  expect(day).toEqual(original);
});
