import {
  sourceRuleCardDecorations,
  sourceImplicitDecoration,
  retargetSourceDecoration,
  sourceDecorationValue,
} from '@/utils/source-implicit-decoration';
const palette = {
  surface: '#1a344d',
  secondary: '#445566',
  secondaryContainer: '#8099b3',
  primarySoft: '#99b3cc',
};
const raw = {
  surface: [0.101, 0.202, 0.303, 1] as const,
  secondary: [0.267, 0.334, 0.401, 1] as const,
  secondaryContainer: [0.501, 0.602, 0.703, 1] as const,
  primarySoft: [0.601, 0.702, 0.803, 1] as const,
};
it('retains inherited raw ColorScheme channels through the card decoration target boundary', () => {
  const d = sourceRuleCardDecorations(false, false, palette, raw);
  expect(d.outer.color).toEqual(raw.surface);
  expect(d.badge.color).toEqual(raw.primarySoft);
  const selected = sourceRuleCardDecorations(true, true, palette, raw);
  expect(selected.outer.border).toEqual(raw.secondary);
  expect(selected.outer.color).toEqual(raw.secondaryContainer);
  expect(selected.badge.color).toEqual(raw.secondaryContainer);
});

it('preserves the actual BorderRadiusGeometry add/subtract/multiply operation order', () => {
  const initial = {
    color: [0, 0, 0, 1] as const,
    border: [0, 0, 0, 0] as const,
    radius: 28,
  };
  const target = { ...initial, radius: 20 };
  const state = retargetSourceDecoration(
    sourceImplicitDecoration(initial, false),
    target,
    220,
  );
  expect(sourceDecorationValue({ ...state, value: 2 / 220 }).radius).toBe(
    28 + (20 - 28) * (2 / 220),
  );
});
const cases: any[] = require('../test-support/source-card-theme146/cases.json');
const references: any[] = require('../test-support/source-card-theme146/results.json');
import {
  sourceThemeTarget,
  sourceThemeMotion,
  sourceThemeValue,
  sourceThemePalette,
  retargetSourceTheme,
  tickSourceTheme,
} from '@/theme/source-theme-motion';
import {
  tickSourceDecoration,
  sourceRgbaHex,
} from '@/utils/source-implicit-decoration';
const themeTarget = (t: any) =>
  sourceThemeTarget(t.palette, t.dark, t.fontToken);
it.each(cases)(
  'matches actual root→BoxDecoration/curve/implicit traces: $id',
  c => {
    let root = sourceThemeMotion(themeTarget(c.initial)),
      selected = c.selected,
      installed = c.installed,
      reduced = c.reduced,
      time = 0,
      visible = true;
    const targets = () => {
      const raw = sourceThemeValue(root);
      return sourceRuleCardDecorations(
        selected,
        installed,
        sourceThemePalette(raw),
        raw.roles,
      );
    };
    let initial = targets(),
      outer = sourceImplicitDecoration(initial.outer, true),
      badge = sourceImplicitDecoration(initial.badge, false);
    const expected = references.find(r => r.id === c.id).snapshots;
    const check = (i: number) => {
      const e = expected[i];
      expect(sourceThemeValue(root).fontToken).toBe(e.font === 'system');
      for (const [state, source] of [
        [outer, e.outer],
        [badge, e.badge],
      ] as const) {
        const v = sourceDecorationValue(state);
        expect(state.value).toBeCloseTo(source.progress, 13);
        expect(state.running).toBe(source.running);
        expect(Math.abs(v.radius - source.value.radius)).toBeLessThanOrEqual(
          1e-11,
        );
        for (const role of ['color', 'border'] as const) {
          v[role].forEach((n, j) =>
            expect(Math.abs(n - source.value[role][j])).toBeLessThanOrEqual(
              1e-11,
            ),
          );
          expect(sourceRgbaHex(v[role])).toBe(source.palette[role]);
        }
      }
    };
    check(0);
    c.steps.forEach((op: any, i: number) => {
      if (op.kind === 'theme') {
        reduced = op.reduced;
        root = tickSourceTheme(
          retargetSourceTheme(root, themeTarget(op.target), reduced),
          time,
        );
      } else if (op.kind === 'selection') {
        selected = op.selected;
        installed = op.installed;
      } else if (op.kind === 'visible') visible = op.value;
      else if (op.kind === 'mount') {
        initial = targets();
        outer = sourceImplicitDecoration(initial.outer, true);
        badge = sourceImplicitDecoration(initial.badge, false);
      } else {
        time = op.time;
        root = tickSourceTheme(root, time);
        outer = tickSourceDecoration(outer, time, visible);
        badge = tickSourceDecoration(badge, time, visible);
      }
      const t = targets();
      outer = tickSourceDecoration(
        retargetSourceDecoration(outer, t.outer, reduced ? 0 : 220),
        time,
        visible,
      );
      badge = tickSourceDecoration(
        retargetSourceDecoration(badge, t.badge, reduced ? 0 : 220),
        time,
        visible,
      );
      check(i + 1);
    });
  },
);
