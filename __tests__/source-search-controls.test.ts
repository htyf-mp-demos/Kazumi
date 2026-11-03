import {
  sourceRangeThumb,
  sourceRangeValues,
} from '@/utils/source-range-slider';
import {
  searchDateErrors,
  searchDateHeader,
  searchMonthLayout,
  searchMonthEdges,
  searchParseSourceIsoDate,
  searchParseCompactDate,
  searchSelectDate,
} from '@/utils/source-search-date';
import { sourceSearchMetrics } from '@/utils/source-search';
import { sourceDropdownLimits } from '@/utils/source-dropdown';

test('overlapping range targets defer selection until direction is known and discrete bounds never cross', () => {
  expect(sourceRangeThumb(0.5, 0.5, 0.5, 300, 0)).toBeNull();
  expect(sourceRangeThumb(0.5, 0.5, 0.5, 300, -1)).toBe(0);
  expect(sourceRangeThumb(0.5, 0.5, 0.5, 300, 1)).toBe(1);
  expect(sourceRangeValues(0.4, 0.6, 0.9, 0, 20)).toEqual([0.6, 0.6]);
  expect(sourceRangeValues(0.4, 0.6, 0.1, 1, 20)).toEqual([0.4, 0.4]);
});
test('date selection supports reverse restart, same-day ranges and a fresh selection after completion', () => {
  expect(searchSelectDate(null, null, '2026-01-10')).toEqual({
    start: '2026-01-10',
    end: null,
  });
  expect(searchSelectDate('2026-01-10', null, '2026-01-05')).toEqual({
    start: '2026-01-05',
    end: null,
  });
  expect(searchSelectDate('2026-01-05', null, '2026-01-05')).toEqual({
    start: '2026-01-05',
    end: '2026-01-05',
  });
  expect(searchSelectDate('2026-01-05', '2026-01-05', '2026-02-01')).toEqual({
    start: '2026-02-01',
    end: null,
  });
});
test('Gregorian row count, leap dates and date range validation distinguish format, bounds and order', () => {
  expect(searchMonthLayout(2026, 2)).toMatchObject({
    first: 6,
    days: 28,
    weeks: 5,
    height: 312,
  });
  expect(searchParseCompactDate('2000/2/29')).toBe('2000-02-29');
  expect(searchParseCompactDate('1900/2/29')).toBeNull();
  expect(searchParseSourceIsoDate('2026-02-30')).toBe('2026-03-02');
  expect(
    searchMonthEdges(searchMonthLayout(2026, 1), 1, '2026-01-03', '2026-01-20'),
  ).toEqual({ leading: true, trailing: true });
  expect(
    searchMonthEdges(searchMonthLayout(2026, 1), 0, '2025-12-01', '2026-01-20')
      .leading,
  ).toBe(false);
  expect(
    searchDateErrors('bad', '2026/1/1', '1970-01-01', '2029-12-31').startError,
  ).toBe('格式无效。');
  expect(
    searchDateErrors('1969/1/1', '2026/1/1', '1970-01-01', '2029-12-31')
      .startError,
  ).toBe('超出范围。');
  expect(
    searchDateErrors('2026/2/1', '2026/1/1', '1970-01-01', '2029-12-31')
      .startError,
  ).toBe('范围无效。');
  expect(searchDateHeader('2025-12-01', '2026-01-01', 2026)).toEqual({
    start: '2025年12月1日',
    end: '2026年1月1日',
  });
});
test('Source search grid/pinning responds to actual body constraints and text scale', () => {
  expect(sourceSearchMetrics(402, 600, 16, true)).toMatchObject({
    columns: 2,
    contentWidth: 362,
    inset: 20,
    pinSearch: true,
  });
  expect(sourceSearchMetrics(402, 419, 16, true).pinSearch).toBe(false);
  expect(sourceSearchMetrics(402, 600, 25, true).pinSearch).toBe(false);
  expect(sourceSearchMetrics(1400, 800, 16, true)).toMatchObject({
    columns: 6,
    contentWidth: 1120,
    inset: 140,
  });
  expect(sourceSearchMetrics(1400, 800, 16, false).contentWidth).toBe(760);
});
test('long dropdown routes keep the selected row aligned and scroll within available height', () => {
  const short = sourceDropdownLimits(200, 56, 800, 4, 2);
  expect(short).toEqual({ top: 100, height: 208, scrollOffset: 0 });
  const long = sourceDropdownLimits(600, 56, 800, 80, 70);
  expect(long.height).toBe(704);
  expect(long.top).toBeGreaterThanOrEqual(0);
  expect(long.scrollOffset).toBeGreaterThan(0);
  expect(long.scrollOffset).toBeLessThanOrEqual(80 * 48 + 16 - long.height);
});
