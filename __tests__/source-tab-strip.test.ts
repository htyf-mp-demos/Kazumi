import cases from '../test-support/source-tab-motion/strip-cases.json';
import results from '../test-support/source-tab-motion/strip-results.json';
import {
  sourceTabCenteredOffset,
  sourceTabStripOffset,
} from '@/utils/source-tab-motion';

test.each([false, true])(
  'strip centers and drag-follow match actual Flutter methods (rtl=%s)',
  rtl => {
    let checked = 0;
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i],
        expected = results[i];
      if (row.rtl !== rtl) continue;
      checked++;
      expect(expected.name).toBe(row.name);
      const center = row.enabled
        ? sourceTabCenteredOffset(
            row.index,
            row.tabWidth,
            row.viewport,
            row.count,
          )
        : 0;
      const follow = row.enabled
        ? sourceTabStripOffset(
            row.index,
            row.value,
            row.tabWidth,
            row.viewport,
            row.count,
          )
        : 0;
      expect(center).toBeCloseTo(expected.initial, 9);
      expect(expected.trace[0]).toEqual({
        action: 'animate',
        offset: expected.initial,
        duration: 300,
        curve: 'ease',
      });
      expect(follow).toBeCloseTo(expected.trace[1].offset, 9);
    }
    expect(checked).toBe(385);
  },
);
