import {
  sourceInkRipple,
  tickSourceInkRipple,
  confirmSourceInkRipple,
  cancelSourceInkRipple,
  sourceInkRipplePaint,
  type SourceInkRipple,
} from '@/utils/source-ink-ripple';
import {
  sourceCatalogAction,
  sourceTonalButtonState,
  type SourceCatalogStatus,
} from '@/utils/source-catalog-action';
type Case = {
  id: string;
  kind: 'ripple' | 'state' | 'action';
  size: readonly [number, number];
  position: readonly [number, number];
  alpha: number;
  reduced: boolean;
  steps: { kind: string; time: number; size: readonly [number, number] }[];
  palette: {
    text: string;
    textSecondary: string;
    secondaryContainer: string;
    onSecondaryContainer: string;
  };
  states: string[];
  status: SourceCatalogStatus;
  busy: boolean;
};
const cases: Case[] = require('../test-support/source-catalog139/cases.json');
const results = require('../test-support/source-catalog139/results.json');
const hex = (v: string | null) => (v && v.length === 7 ? v + 'ff' : v);
function close(actual: any, expected: any) {
  if (typeof expected === 'number') expect(actual).toBeCloseTo(expected, 10);
  else if (Array.isArray(expected)) {
    expect(actual).toHaveLength(expected.length);
    expected.forEach((v, i) => close(actual[i], v));
  } else if (expected && typeof expected === 'object') {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
    Object.keys(expected).forEach(k => close(actual[k], expected[k]));
  } else expect(actual).toEqual(expected);
}
const snapshot = (r: SourceInkRipple) => ({
  disposed: r.disposed,
  paint: sourceInkRipplePaint(r),
  clocks: [r.fadeIn.value, r.radius.value, r.fadeOut.value],
  running: [r.fadeIn.running, r.radius.running, r.fadeOut.running],
});
// A Dart Controller adapter receives elapsed time immediately; the host clock
// establishes each new epoch on its first callback. Anchor events explicitly.
const anchor = (r: SourceInkRipple, time: number) => ({
  ...r,
  fadeIn:
    r.fadeIn.running && r.fadeIn.anchor === null
      ? { ...r.fadeIn, anchor: time }
      : r.fadeIn,
  radius:
    r.radius.running && r.radius.anchor === null
      ? { ...r.radius, anchor: time }
      : r.radius,
  fadeOut:
    r.fadeOut.running && r.fadeOut.anchor === null
      ? { ...r.fadeOut, anchor: time }
      : r.fadeOut,
});
it.each(cases)('matches unchanged Source execution: $id', c => {
  const expected = results.find((r: any) => r.id === c.id);
  if (c.kind === 'state') {
    const state = sourceTonalButtonState(
      {
        disabled: c.states.includes('disabled'),
        pressed: c.states.includes('pressed'),
        hovered: c.states.includes('hovered'),
        focused: c.states.includes('focused'),
      },
      c.palette,
    );
    close(
      {
        ...state,
        background: hex(state.background),
        foreground: hex(state.foreground),
        overlay: hex(state.overlay),
      },
      expected.state,
    );
  } else if (c.kind === 'action') {
    const a = sourceCatalogAction(c.status, c.busy),
      tree = expected.tree;
    expect(a.installed).toBe(tree.type === 'padding');
    const children = (a.installed ? tree.child : tree.child).children;
    expect(a.label).toBe(children[2].label);
    if (!a.installed) expect(a.enabled).toBe(tree.enabled);
    expect(a.icon).toBe(
      c.busy ? (c.status === 'install' ? 'add' : 'sync') : children[0].name,
    );
    expect(c.busy).toBe(children[0].type === 'loader');
  } else {
    let r = anchor(
        sourceInkRipple(1, c.position, c.size, '#abcdef', c.alpha, c.reduced),
        0,
      ),
      time = 0;
    close(snapshot(r), expected.snapshots[0]);
    c.steps.forEach((op, i) => {
      if (op.kind === 'sample') {
        time = op.time;
        r = tickSourceInkRipple(r, time);
      } else if (op.kind === 'confirm')
        r = anchor(confirmSourceInkRipple(r, c.reduced), time);
      else if (op.kind === 'cancel')
        r = anchor(cancelSourceInkRipple(r, c.reduced), time);
      else if (op.kind === 'resize') r = { ...r, size: op.size };
      close(snapshot(r), expected.snapshots[i + 1]);
    });
  }
});
it('muting retains progress/epoch and resume catches elapsed time', () => {
  let r = sourceInkRipple(1, [0, 0], [108, 48], '#abcdef', 26);
  r = tickSourceInkRipple(tickSourceInkRipple(r, 1000), 1030);
  const before = snapshot(r);
  expect(snapshot(tickSourceInkRipple(r, 1110, false))).toEqual(before);
  r = tickSourceInkRipple(r, 1110);
  expect(r.radius.value).toBeCloseTo(0.11);
  expect(r.fadeIn.running).toBe(false);
});
it('fresh cancellation disposes immediately and later confirm cannot resurrect it', () => {
  const r = cancelSourceInkRipple(
    sourceInkRipple(1, [3, 9], [108, 48], '#abcdef', 26),
  );
  expect(r.disposed).toBe(true);
  expect(confirmSourceInkRipple(r)).toBe(r);
  expect(tickSourceInkRipple(r, 1000)).toBe(r);
});
it('a live resize changes the center while preserving the creation target radius', () => {
  let r = sourceInkRipple(1, [10, 10], [108, 48], '#abcdef', 26);
  r = tickSourceInkRipple(tickSourceInkRipple(r, 0), 100);
  const before = sourceInkRipplePaint(r),
    after = sourceInkRipplePaint({ ...r, size: [208, 96] });
  expect(after.r).toBe(before.r);
  expect(after.cx).toBeGreaterThan(before.cx);
  expect(after.cy).toBeGreaterThan(before.cy);
});
