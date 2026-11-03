import {
  sourceButtonMotion,
  retargetSourceButtonMotion,
  tickSourceButtonMotion,
  sourceButtonMotionValue,
} from '@/utils/source-button-motion';
import {
  sourceButtonBackgroundBuild,
  type SourceButtonBackground,
} from '@/utils/source-button-background';
import {
  sourceInkClock,
  animateSourceInkClock,
  tickSourceInkClock,
  type SourceInkClock,
} from '@/utils/source-ink-ripple';
const cases: any[] = require('../test-support/source-button141/cases.json');
const results = require('../test-support/source-button141/results.json');
function close(a: any, b: any) {
  if (typeof b === 'number') expect(a).toBeCloseTo(b, 11);
  else if (b && typeof b === 'object') {
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    Object.keys(b).forEach(k => close(a[k], b[k]));
  } else expect(a).toEqual(b);
}
it.each(cases.filter(c => c.kind === 'motion'))(
  'matches unchanged Flutter implicit methods: $id',
  c => {
    let s = sourceButtonMotion(
        c.initial.color,
        c.initial.elevation,
        c.initial.textToken,
        c.initial.iconToken,
      ),
      time = 0;
    const expected = results.find((r: any) => r.id === c.id).snapshots;
    const sample = () => {
      const v = sourceButtonMotionValue(s);
      return Object.fromEntries(
        ['text', 'icon', 'elevation'].map(k => [
          k,
          {
            value: v[k as keyof typeof v],
            progress: s[k as keyof typeof s].clock.value,
            running: s[k as keyof typeof s].clock.running,
          },
        ]),
      );
    };
    close(sample(), expected[0]);
    c.steps.forEach((op: any, i: number) => {
      if (op.kind === 'update') {
        s = retargetSourceButtonMotion(
          s,
          op.color,
          op.elevation,
          op.textToken,
          op.iconToken,
          op.reduced,
        );
        s = tickSourceButtonMotion(s, time);
      } else {
        time = op.time;
        s = tickSourceButtonMotion(s, time);
      }
      close(sample(), expected[i + 1]);
    });
  },
);
it.each(cases.filter(c => c.kind === 'background'))(
  'matches actual Source background deferral block: $id',
  c => {
    let s: SourceButtonBackground = { elevation: null, background: null },
      clock: SourceInkClock | null = null,
      rendered: string | null = null,
      request = false,
      time = 0;
    const expected = results.find((r: any) => r.id === c.id).snapshots;
    const sample = () => ({
      color: rendered,
      elevation: s.elevation,
      requestedRebuild: request,
      progress: clock?.value ?? null,
      running: clock?.running ?? false,
    });
    close(sample(), expected[0]);
    c.steps.forEach((op: any, i: number) => {
      if (op.kind === 'build') {
        request = false;
        const r = sourceButtonBackgroundBuild(s, op.elevation, op.color);
        s = r.state;
        rendered = r.color;
        if (r.defer)
          clock = tickSourceInkClock(
            animateSourceInkClock(sourceInkClock(), 1, 200, true, c.reduced),
            time,
          );
      } else {
        time = op.time;
        if (clock) {
          const wasRunning = clock.running;
          clock = tickSourceInkClock(clock, time);
          if (wasRunning && !clock.running) request = true;
        }
      }
      close(sample(), expected[i + 1]);
    });
  },
);
it('keeps idle models stable and muted values frozen, then catches up on resume', () => {
  const initial = sourceButtonMotion('#123456ff', 0, 'a', 'a');
  expect(tickSourceButtonMotion(initial, 50)).toBe(initial);
  let s = retargetSourceButtonMotion(initial, '#abcdef61', 1, 'a', 'a', false);
  s = tickSourceButtonMotion(tickSourceButtonMotion(s, 1000), 1050);
  const before = sourceButtonMotionValue(s);
  expect(tickSourceButtonMotion(s, 1150, false)).toBe(s);
  s = tickSourceButtonMotion(s, 1150);
  expect(sourceButtonMotionValue(s).text).not.toEqual(before.text);
  s = tickSourceButtonMotion(s, 1201);
  expect(s.text.clock.running).toBe(false);
  expect(tickSourceButtonMotion(s, 1300)).toBe(s);
});
it('restarts only the icon controller for an unrelated theme change at a raw float value', () => {
  let s = retargetSourceButtonMotion(
    sourceButtonMotion('#1d192bff', 0, '0', '0'),
    '#1d1b2061',
    1,
    '0',
    '0',
    false,
  );
  s = tickSourceButtonMotion(tickSourceButtonMotion(s, 0), 7);
  const v = sourceButtonMotionValue(s);
  const next = retargetSourceButtonMotion(s, '#1d1b2061', 1, '0', '1', false);
  expect(next.text).toBe(s.text);
  expect(next.elevation).toBe(s.elevation);
  expect(next.icon.begin).toEqual(v.icon);
  expect(next.icon.begin.some(n => n * 255 !== Math.round(n * 255))).toBe(true);
  expect(next.icon.clock.duration).toBe(200);
});
