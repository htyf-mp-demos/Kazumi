import cases from '../test-support/source-tab-motion/cases.json';
import results from '../test-support/source-tab-motion/results.json';
import {
  sourceElasticTabEdges,
  sourceTabPagePlan,
  sourceTabColorWeight,
  sourceTabLabelColor,
  sourceTabEase,
} from '@/utils/source-tab-motion';
import pagerCases from '../test-support/source-tab-motion/pager-cases.json';
import pagerResults from '../test-support/source-tab-motion/pager-results.json';
import labelCases from '../test-support/source-tab-motion/label-cases.json';
import labelResults from '../test-support/source-tab-motion/label-results.json';
import easeCases from '../test-support/source-tab-motion/ease-cases.json';
import easeResults from '../test-support/source-tab-motion/ease-results.json';

test.each([
  'tap/false',
  'tap/true',
  'swipe/false',
  'swipe/true',
  'completed/false',
  'completed/true',
  'interrupted/false',
  'interrupted/true',
])(
  '%s indicator edges match the extracted Flutter method executed in Dart',
  group => {
    const rows = cases
      .map((row, index) => ({ row, expected: results[index] }))
      .filter(({ row }) => row.name.startsWith(group + '/'));
    expect(rows.length).toBeGreaterThan(0);
    for (const { row, expected } of rows) {
      expect(expected.name).toBe(row.name);
      const actual = sourceElasticTabEdges(
        row.value,
        row,
        row.width,
        row.count,
        row.rtl,
      );
      expect(actual.left).toBeCloseTo(expected.left, 9);
      expect(actual.right).toBeCloseTo(expected.right, 9);
    }
  },
);

test.each([0, 300])(
  'weekday page plans match actual Flutter warp traces for duration %i',
  duration => {
    for (let i = 0; i < pagerCases.length; i++) {
      const row = pagerCases[i];
      if (row.duration !== duration) continue;
      const plan = sourceTabPagePlan(
        row.previousIndex,
        row.index,
        row.page,
        row.count,
      );
      const trace: Record<string, unknown>[] = [];
      if (plan.animate) {
        if (plan.jump !== null)
          trace.push({ action: 'jump', page: plan.jump, order: plan.order });
        if (duration === 0)
          trace.push({ action: 'jump', page: plan.to, order: plan.order });
        else
          trace.push({
            action: 'animate',
            from: plan.from,
            to: plan.to,
            duration,
            curve: 'ease',
            order: plan.order,
          });
        trace.push({ action: 'restore', order: [0, 1, 2, 3, 4, 5, 6] });
      }
      expect(pagerResults[i].name).toBe(row.name);
      expect(trace).toEqual(pagerResults[i].trace);
    }
  },
);

test('tab easing follows the actual installed Flutter Cubic solver, including its stopping tolerance', () => {
  for (let i = 0; i < easeCases.length; i++) {
    expect(easeResults[i].name).toBe(easeCases[i].name);
    expect(sourceTabEase(easeCases[i].t)).toBeCloseTo(easeResults[i].value, 12);
  }
});

test.each(['tap', 'swipe', 'completed', 'interrupted'])(
  '%s weekday color weights match actual Flutter progress methods',
  kind => {
    for (let i = 0; i < labelCases.length; i++) {
      const row = labelCases[i],
        expected = labelResults[i];
      if (!row.name.includes('/' + kind + '/')) continue;
      expect(expected.name).toBe(row.name);
      for (let tab = 0; tab < row.count; tab++) {
        const weight = sourceTabColorWeight(row.value, row, tab, row.count);
        expect(weight).toBeCloseTo(expected.weights[tab], 12);
        expect(sourceTabLabelColor(row.unselected, row.selected, weight)).toBe(
          expected.colors[tab],
        );
      }
    }
  },
);
