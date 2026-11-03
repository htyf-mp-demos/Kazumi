import {
  sourceImplicitDecoration,
  sourceDecorationValue,
  sourceRgbaHex,
  sourceRuleCardDecorations,
  retargetSourceDecoration,
  tickSourceDecoration,
  type SourceDecoration,
} from '@/utils/source-implicit-decoration';
type ReferenceCase = {
  id: string;
  initial: SourceDecoration;
  emphasized: boolean;
  steps: (
    | { kind: 'update'; target: SourceDecoration; duration: number }
    | { kind: 'sample'; elapsed: number }
  )[];
};
const cases: ReferenceCase[] = require('../test-support/source-rule-card138/cases.json');
const results = require('../test-support/source-rule-card138/results.json');
function close(actual: any, expected: any) {
  if (typeof expected === 'number') expect(actual).toBeCloseTo(expected, 11);
  else if (Array.isArray(expected)) {
    expect(actual).toHaveLength(expected.length);
    expected.forEach((v, i) => close(actual[i], v));
  } else if (expected && typeof expected === 'object') {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
    Object.keys(expected).forEach(k => close(actual[k], expected[k]));
  } else expect(actual).toEqual(expected);
}
it.each(cases)('matches actual Flutter framework method execution: $id', c => {
  let state = sourceImplicitDecoration(c.initial, c.emphasized);
  const expected = results.find((v: any) => v.id === c.id).snapshots;
  const snapshot = () => ({
    decoration: sourceDecorationValue(state),
    value: state.value,
    running: state.running,
  });
  close(snapshot(), expected[0]);
  c.steps.forEach((op: any, i: number) => {
    if (op.kind === 'update') {
      state = retargetSourceDecoration(state, op.target, op.duration);
      // The host starts an epoch on its first callback; Dart receives elapsed.
      if (state.running && state.anchor === null)
        state = tickSourceDecoration(state, 0);
    } else state = tickSourceDecoration(state, op.elapsed);
    close(snapshot(), expected[i + 1]);
  });
});
const palette = {
  surface: '#f6f2fa',
  secondary: '#625b71',
  secondaryContainer: '#e8def8',
  primarySoft: '#eaddff',
};
it('keeps outer and badge endpoint roles independent and transparent border channels black', () => {
  const plain = sourceRuleCardDecorations(false, false, palette);
  const selected = sourceRuleCardDecorations(true, false, palette);
  const installed = sourceRuleCardDecorations(false, true, palette);
  expect(plain.outer.radius).toBe(28);
  expect(selected.outer.radius).toBe(20);
  expect(plain.outer.border).toEqual([0, 0, 0, 0]);
  expect(selected.badge.radius).toBe(16);
  expect(installed.badge.radius).toBe(24);
  expect(installed.badge.color).toEqual(selected.badge.color);
  expect(installed.outer).toEqual(plain.outer);
});
const a = sourceRuleCardDecorations(false, false, palette).outer,
  b = sourceRuleCardDecorations(true, false, palette).outer;
it('muted frames preserve published values and resume catches elapsed time', () => {
  let state = retargetSourceDecoration(
    sourceImplicitDecoration(a, true),
    b,
    220,
  );
  state = tickSourceDecoration(state, 1000);
  state = tickSourceDecoration(state, 1055);
  const frozen = state;
  expect(tickSourceDecoration(state, 1110, false)).toBe(frozen);
  state = tickSourceDecoration(state, 1110);
  expect(state.value).toBe(0.5);
  state = tickSourceDecoration(state, 1300);
  expect(state.running).toBe(false);
  expect(sourceDecorationValue(state)).toEqual(b);
});
it('retargets raw float channels before native 8-bit color projection', () => {
  let state = retargetSourceDecoration(
    sourceImplicitDecoration(a, true),
    b,
    220,
  );
  state = tickSourceDecoration(tickSourceDecoration(state, 0), 11);
  const current = sourceDecorationValue(state);
  expect(current.color.some(v => v * 255 !== Math.round(v * 255))).toBe(true);
  state = retargetSourceDecoration(state, a, 220);
  expect(state.begin).toEqual(current);
  expect(sourceRgbaHex(current.color)).toMatch(/^#[0-9a-f]{8}$/);
});
it('does not conflate the linear badge curve with the emphasized outer curve', () => {
  const sample = (emphasized: boolean): SourceDecoration => {
    let state = retargetSourceDecoration(
      sourceImplicitDecoration(a, emphasized),
      b,
      220,
    );
    state = tickSourceDecoration(tickSourceDecoration(state, 0), 110);
    return sourceDecorationValue(state);
  };
  expect(sample(false).radius).toBe(24);
  expect(sample(true).radius).toBeLessThan(22);
});
