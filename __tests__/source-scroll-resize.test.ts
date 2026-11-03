import cases from '../test-support/source-nested-scroll/resize-cases.json';
import results from '../test-support/source-nested-scroll/resize-results.json';
import { sourceScrollResize } from '@/utils/source-nested-scroll';

test('Timeline finite extent changes retain/clamp exactly like the actual Source range-maintaining method', () => {
  expect(cases).toHaveLength(3240);
  cases.forEach((row, i) => {
    const extra = { viewport: 600, physics: 'clamp' as const };
    expect(
      sourceScrollResize(
        { ...row.old, ...extra },
        { ...row.next, ...extra },
        row.velocity,
      ),
    ).toBe(results[i]);
  });
});
