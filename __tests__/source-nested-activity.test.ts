import cases from '../test-support/source-nested-scroll/activity-cases.json';
import results from '../test-support/source-nested-scroll/activity-results.json';
import {
  sourceNestedBallistic,
  sourceAdvanceNested,
} from '@/utils/source-nested-activity';
import type {
  SourceNestedPositions,
  SourceScrollPosition,
} from '@/utils/source-nested-scroll';

function position(p: (typeof cases)[number]['outer']): SourceScrollPosition {
  return { ...p, physics: p.physics === 'bounce' ? 'bounce' : 'clamp' };
}
test.each(['clamp', 'bounce'])(
  '%s nested activity ownership/settling matches actual Source factories and ticker methods',
  physics => {
    let checked = 0;
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i],
        expected = results[i];
      if (!row.name.startsWith('drag/' + physics + '/')) continue;
      checked++;
      expect(expected.name).toBe(row.name);
      let state: SourceNestedPositions = {
        outer: position(row.outer),
        inner: row.inner.map(position),
        floatHeader: false,
      };
      let motion = sourceNestedBallistic(state, row.velocity, 2);
      row.times.forEach((time, index) => {
        const next = sourceAdvanceNested(state, motion, time),
          reference = expected.steps[index];
        expect(next.positions.outer.pixels).toBeCloseTo(reference.outer, 8);
        expect(next.positions.inner).toHaveLength(reference.inner.length);
        next.positions.inner.forEach((p, j) =>
          expect(p.pixels).toBeCloseTo(reference.inner[j], 8),
        );
        expect(next.motion.outer?.mode ?? 'idle').toBe(reference.outerMode);
        expect(next.motion.inner.map(a => a?.mode ?? 'idle')).toEqual(
          reference.innerModes,
        );
        expect(next.motion.outer?.velocity ?? 0).toBeCloseTo(
          reference.outerVelocity,
          8,
        );
        next.motion.inner.forEach((a, j) =>
          expect(a?.velocity ?? 0).toBeCloseTo(reference.innerVelocities[j], 8),
        );
        state = next.positions;
        motion = next.motion;
      });
    }
    expect(checked).toBe(135);
  },
);
