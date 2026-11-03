import cases from '../test-support/source-search-controls/cases.json';
import results from '../test-support/source-search-controls/results.json';
import { sourceDropdownLimits } from '@/utils/source-dropdown';
import { sourceRangeStep, sourceRangeThumb } from '@/utils/source-range-slider';
import { searchSelectDate } from '@/utils/source-search-date';
test('search controls match actual installed Flutter dropdown, range and date-selection methods', () => {
  expect(cases.length).toBeGreaterThan(900);
  cases.forEach((r, i) => {
    const expected = results[i];
    expect(expected.name).toBe(r.name);
    if (r.kind === 'dropdown' && 'height' in r && 'top' in expected) {
      const actual = sourceDropdownLimits(
        r.top!,
        r.buttonHeight!,
        r.height!,
        r.count!,
        r.selected!,
      );
      expect(actual.top).toBeCloseTo(expected.top!, 9);
      expect(actual.height).toBeCloseTo(expected.height!, 9);
      expect(actual.scrollOffset).toBeCloseTo(expected.scrollOffset!, 9);
    } else if (r.kind === 'range' && 'width' in r && 'thumb' in expected) {
      expect(
        sourceRangeThumb(
          r.start as number,
          r.end as number,
          r.value!,
          r.width!,
          r.dx!,
        ),
      ).toBe(
        expected.thumb === 'start' ? 0 : expected.thumb === 'end' ? 1 : null,
      );
      expect(sourceRangeStep(r.value!, r.divisions!)).toBeCloseTo(
        expected.rounded!,
        10,
      );
    } else if (r.kind === 'date' && 'dates' in r && 'steps' in expected) {
      let state = {
        start: r.start as string | null,
        end: r.end as string | null,
      };
      r.dates!.forEach((date, j) => {
        state = searchSelectDate(state.start, state.end, date);
        expect(state).toEqual(expected.steps![j]);
      });
    } else throw Error(r.name);
  });
});
