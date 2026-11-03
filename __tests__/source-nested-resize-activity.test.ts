import cases from '../test-support/source-nested-scroll/activity-resize-cases.json';
import results from '../test-support/source-nested-scroll/activity-resize-results.json';
import {
  sourceAdvanceNested,
  sourceNestedBallistic,
  sourceResizeNestedMotion,
} from '@/utils/source-nested-activity';
import {
  sourceScrollResize,
  type SourceNestedPositions,
  type SourceScrollPosition,
} from '@/utils/source-nested-scroll';

test('moving/idle nested activities reset selectively with actual Source dimension-change callbacks', () => {
  expect(cases).toHaveLength(270);
  cases.forEach((row, i) => {
    const convert = (p: typeof row.outer): SourceScrollPosition => ({
      ...p,
      physics: p.physics === 'bounce' ? 'bounce' : 'clamp',
    });
    let state: SourceNestedPositions = {
      outer: convert(row.outer),
      inner: row.inner.map(convert),
      floatHeader: false,
    };
    let motion = sourceNestedBallistic(state, row.velocity, 2);
    row.times.forEach((time, tick) => {
      const next = sourceAdvanceNested(state, motion, time);
      state = next.positions;
      motion = next.motion;
      row.resizeEvents
        .filter(e => e.time === time)
        .forEach(change => {
          const resize = (
            p: SourceScrollPosition,
            dims: { min?: number; max?: number; viewport?: number } | undefined,
            v: number,
          ) => {
            if (!dims) return p;
            const updated = { ...p, ...dims };
            return { ...updated, pixels: sourceScrollResize(p, updated, v) };
          };
          const outer = resize(
            state.outer,
            change.outer,
            motion.outer?.velocity ?? 0,
          );
          const inner = state.inner.map((p, j) =>
            resize(p, change.inner[j], motion.inner[j]?.velocity ?? 0),
          );
          const changed = (a: SourceScrollPosition, b: SourceScrollPosition) =>
            a.min !== b.min || a.max !== b.max || a.viewport !== b.viewport;
          const positions = { ...state, outer, inner };
          motion = sourceResizeNestedMotion(
            positions,
            motion,
            time,
            changed(outer, state.outer),
            inner.map((p, j) => changed(p, state.inner[j])),
          );
          state = positions;
        });
      const expected = results[i].steps[tick];
      expect(state.outer.pixels).toBeCloseTo(expected.outer, 8);
      state.inner.forEach((p, j) =>
        expect(p.pixels).toBeCloseTo(expected.inner[j], 8),
      );
      expect(motion.outer?.mode ?? 'idle').toBe(expected.outerMode);
      expect(motion.inner.map(a => a?.mode ?? 'idle')).toEqual(
        expected.innerModes,
      );
      expect(motion.outer?.velocity ?? 0).toBeCloseTo(
        expected.outerVelocity,
        8,
      );
      motion.inner.forEach((a, j) =>
        expect([row.name, time, j, a?.velocity ?? 0]).toEqual([
          row.name,
          time,
          j,
          expect.closeTo(expected.innerVelocities[j], 8),
        ]),
      );
    });
  });
});
