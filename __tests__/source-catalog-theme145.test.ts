import {
  sourceThemeTarget,
  sourceThemeMotion,
  sourceThemeValue,
  sourceThemePalette,
  retargetSourceTheme,
  tickSourceTheme,
} from '@/theme/source-theme-motion';
import {
  sourceButtonMotion,
  sourceButtonMotionValue,
  retargetSourceButtonMotion,
  tickSourceButtonMotion,
} from '@/utils/source-button-motion';
import { sourceRgba } from '@/utils/source-implicit-decoration';
const cases: any[] = require('../test-support/source-catalog-theme145/cases.json');
const reference: any[] = require('../test-support/source-catalog-theme145/results.json');
const target = (t: any) => sourceThemeTarget(t.palette, t.dark, t.fontToken);
it.each(cases)(
  'matches actual two-stage Flutter TextStyle/color/controller methods: $id',
  c => {
    let root = sourceThemeMotion(target(c.initial)),
      time = 0,
      busy = c.busy,
      reduced = c.reduced;
    const style = () => {
      const v = sourceThemeValue(root),
        p = sourceThemePalette(v);
      return {
        foreground: busy
          ? sourceRgba(p.text + '61')
          : v.roles.onSecondaryContainer,
        systemFont: v.fontToken,
      };
    };
    const initial = style();
    let text = sourceButtonMotion(
      '#000000',
      0,
      String(initial.systemFont),
      JSON.stringify(sourceThemeValue(root)),
      initial,
    );
    const expected = reference.find(r => r.id === c.id).snapshots;
    const check = (i: number) => {
      const value = sourceButtonMotionValue(text),
        e = expected[i];
      expect(value.systemFont).toBe(e.text.value.fontFamily === 'system');
      expect(text.text.clock.value).toBeCloseTo(e.text.progress, 13);
      expect(text.text.clock.running).toBe(e.text.running);
      expect(sourceThemeValue(root).fontToken).toBe(e.root.value.fontToken);
      for (let n = 0; n < 4; n++)
        expect(
          Math.abs(value.text[n] - e.text.value.color[n]),
        ).toBeLessThanOrEqual(1e-14);
    };
    check(0);
    c.steps.forEach((op: any, i: number) => {
      if (op.kind === 'theme') {
        reduced = op.reduced;
        root = tickSourceTheme(
          retargetSourceTheme(root, target(op.target), reduced),
          time,
        );
      } else if (op.kind === 'busy') busy = op.busy;
      else {
        time = op.time;
        root = tickSourceTheme(root, time);
        text = tickSourceButtonMotion(text, time);
      }
      const next = style();
      text = tickSourceButtonMotion(
        retargetSourceButtonMotion(
          text,
          '#000000',
          0,
          String(next.systemFont),
          JSON.stringify(sourceThemeValue(root)),
          reduced,
          next,
        ),
        time,
      );
      check(i + 1);
    });
  },
);
it('preserves raw enabled channels but Source disabled opacity rounds RGB through ARGB', () => {
  const r = sourceThemeTarget(cases[0].initial.palette, false, false);
  const p = sourceThemePalette({
    ...r,
    roles: {
      ...r.roles,
      text: [0.101, 0.202, 0.303, 1],
      onSecondaryContainer: [0.101, 0.202, 0.303, 1],
    },
  });
  const raw: [number, number, number, number] = [0.101, 0.202, 0.303, 1];
  const enabled = sourceButtonMotionValue(
    sourceButtonMotion('#000000', 0, 'a', 'a', {
      foreground: raw,
      systemFont: false,
    }),
  );
  const disabled = sourceButtonMotionValue(
    sourceButtonMotion('#000000', 0, 'a', 'a', {
      foreground: sourceRgba(p.text + '61'),
      systemFont: false,
    }),
  );
  expect(enabled.text).toEqual(raw);
  expect(disabled.text).toEqual([26 / 255, 52 / 255, 77 / 255, 97 / 255]);
});
