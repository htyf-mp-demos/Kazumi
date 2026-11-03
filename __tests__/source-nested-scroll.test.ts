import cases from '../test-support/source-nested-scroll/cases.json';
import results from '../test-support/source-nested-scroll/results.json';
import {
  sourceNestedDrag,
  sourceNestedPointer,
  sourceNestedMetrics,
  sourceNestOffset,
  sourceUnnestOffset,
  type SourceNestedPositions,
  type SourceScrollPosition,
} from '@/utils/source-nested-scroll';

function check(actual: unknown, expected: unknown) {
  if (typeof expected === 'number') {
    expect(actual).toBeCloseTo(expected, 9);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual)).toBe(true);
    const list = actual as unknown[];
    expect(list).toHaveLength(expected.length);
    expected.forEach((item, i) => check(list[i], item));
    return;
  }
  if (expected && typeof expected === 'object') {
    expect(actual && typeof actual === 'object').toBe(true);
    const obj = actual as Record<string, unknown>;
    expect(Object.keys(obj).sort()).toEqual(Object.keys(expected).sort());
    for (const [key, value] of Object.entries(expected)) check(obj[key], value);
    return;
  }
  expect(actual).toBe(expected);
}
function position(row: (typeof cases)[number]['outer']): SourceScrollPosition {
  return { ...row, physics: row.physics === 'bounce' ? 'bounce' : 'clamp' };
}
function snapshot(state: SourceNestedPositions) {
  return {
    outer: state.outer.pixels,
    inner: state.inner.map(p => p.pixels),
    direction: state.direction,
    metrics: [-600, 0, 600].map(v =>
      state.inner.map(p => sourceNestedMetrics(state.outer, p, v)),
    ),
    offsets: state.inner.map(p =>
      [-100, 0, 45, 90, 120, 600].map(v => ({
        nest: sourceNestOffset(v, state.outer, p),
        unnest: sourceUnnestOffset(v, state.outer, p),
        outerNest: sourceNestOffset(v, state.outer, state.outer, true),
        outerUnnest: sourceUnnestOffset(v, state.outer, state.outer, true),
      })),
    ),
  };
}

test.each(['drag/clamp', 'drag/bounce', 'pointer/clamp', 'pointer/bounce'])(
  '%s shared positions, combined metrics and offset mappings match actual Source methods',
  group => {
    let checked = 0;
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i],
        expected = results[i];
      if (!row.name.startsWith(group + '/')) continue;
      expect(expected.name).toBe(row.name);
      checked++;
      let state: SourceNestedPositions = {
        outer: position(row.outer),
        inner: row.inner.map(position),
        floatHeader: row.floatHeader,
      };
      row.steps.forEach((delta, step) => {
        const previous = JSON.stringify(state);
        const next =
          row.mode === 'drag'
            ? sourceNestedDrag(state, delta)
            : sourceNestedPointer(state, delta);
        expect(JSON.stringify(state)).toBe(previous);
        check(snapshot(next), expected.steps[step]);
        state = next;
      });
    }
    expect(checked).toBe(54);
  },
);
