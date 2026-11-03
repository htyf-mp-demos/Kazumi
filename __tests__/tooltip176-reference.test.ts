import { sourceTooltipPosition } from '@/utils/source-tooltip';
import { runTooltip176Case } from '../test-support/tooltip176-clock-port';
const cases: {
  id: string;
  kind: string;
  [key: string]: any;
}[] = require('../test-support/source-tooltip176/cases.json');
const source: {
  id: string;
  [key: string]: any;
}[] = require('../test-support/source-tooltip176/source-results.json');
test.each(cases)(
  'unchanged original Tooltip methods/position function: $id',
  c => {
    const expected = source.find(r => r.id === c.id);
    expect(
      c.kind === 'position'
        ? {
            id: c.id,
            position: sourceTooltipPosition({
              size: c.size,
              child: c.child,
              target: c.target,
              below: c.below,
            }),
          }
        : runTooltip176Case(c),
    ).toEqual(expected);
  },
);
