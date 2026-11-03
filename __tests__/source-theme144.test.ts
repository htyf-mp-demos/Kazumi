import {
  sourceThemeTarget,
  sourceThemeMotion,
  sourceThemeValue,
  sourceThemePalette,
  retargetSourceTheme,
  tickSourceTheme,
  type SourceThemeValue,
} from '@/theme/source-theme-motion';
import type { ThemePalette } from '@/theme/colors';
type Target = { palette: ThemePalette; dark: boolean; fontToken: boolean };
type Case = {
  id: string;
  initial: Target;
  reduced: boolean;
  steps: (
    | { kind: 'update'; target: Target; reduced: boolean }
    | { kind: 'sample'; time: number }
  )[];
};
const cases: Case[] = require('../test-support/source-theme144/cases.json');
const reference = require('../test-support/source-theme144/results.json');
const target = (t: Target) => sourceThemeTarget(t.palette, t.dark, t.fontToken);
function compare(value: SourceThemeValue, expected: SourceThemeValue) {
  expect(value.dark).toBe(expected.dark);
  expect(value.fontToken).toBe(expected.fontToken);
  expect(Object.keys(value.roles).sort()).toEqual(
    Object.keys(expected.roles).sort(),
  );
  for (const key of Object.keys(value.roles) as (keyof typeof value.roles)[])
    for (let i = 0; i < 4; i++)
      expect(
        Math.abs(value.roles[key][i] - expected.roles[key][i]),
      ).toBeLessThanOrEqual(1e-14);
}
it.each(cases)(
  'matches actual unchanged Flutter role/controller traces: $id',
  c => {
    let state = sourceThemeMotion(target(c.initial)),
      time = 0;
    const expected = reference.find(
      (r: { id: string }) => r.id === c.id,
    ).snapshots;
    const check = (i: number) => {
      compare(sourceThemeValue(state), expected[i].value);
      expect(sourceThemePalette(sourceThemeValue(state))).toEqual(
        expected[i].palette,
      );
      expect(state.clock.value).toBeCloseTo(expected[i].progress, 14);
      expect(state.clock.running).toBe(expected[i].running);
    };
    check(0);
    c.steps.forEach((step, i) => {
      if (step.kind === 'update')
        state = tickSourceTheme(
          retargetSourceTheme(state, target(step.target), step.reduced),
          time,
        );
      else {
        time = step.time;
        state = tickSourceTheme(state, time);
      }
      check(i + 1);
    });
  },
);
it('does not restart for identical mapped targets even when target objects have new identities', () => {
  const a = target(cases[0].initial),
    b = target((cases[0].steps[0] as { target: Target }).target);
  let state = tickSourceTheme(
    retargetSourceTheme(sourceThemeMotion(a), b, false),
    0,
  );
  state = tickSourceTheme(state, 53);
  expect(
    retargetSourceTheme(state, { ...b, roles: { ...b.roles } }, true),
  ).toBe(state);
});
it('retargets raw fractional channels rather than the rounded RN color strings', () => {
  const a = target(cases[0].initial),
    b = target((cases[0].steps[0] as { target: Target }).target);
  const state = tickSourceTheme(
    tickSourceTheme(retargetSourceTheme(sourceThemeMotion(a), b, false), 0),
    37,
  );
  const current = sourceThemeValue(state),
    reverse = retargetSourceTheme(state, a, false);
  expect(reverse.begin).toEqual(current);
  expect(current.roles.primary.some(v => v * 255 !== Math.round(v * 255))).toBe(
    true,
  );
  expect(sourceThemePalette(current).primary).toMatch(/^#[0-9a-f]{6}$/);
  expect(sourceThemePalette(current).primary + '14').toMatch(/^#[0-9a-f]{8}$/);
});
