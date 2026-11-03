import {
  sourceInkSparkle,
  tickSourceInkSparkle,
  sourceInkSparkleUniforms,
} from '@/utils/source-ink-sparkle';
import { createSourceSparkleProgram } from '@/services/source-ink-sparkle-program';
type Case = {
  id: string;
  size: readonly [number, number];
  position: readonly [number, number];
  color: string;
  seed: number;
  reduced: boolean;
  shaderReady: boolean;
  steps: { kind: string; time: number; size: readonly [number, number] }[];
};
const cases: Case[] = require('../test-support/source-ink-sparkle140/cases.json');
const results = require('../test-support/source-ink-sparkle140/results.json');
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
it.each(cases)(
  'matches unchanged InkSparkle/TweenSequence execution: $id',
  c => {
    let s = sourceInkSparkle(1, c.position, c.size, c.color, c.seed, c.reduced),
      ready = c.shaderReady;
    s = tickSourceInkSparkle(s, 0);
    const expected = results.find((r: any) => r.id === c.id).snapshots;
    const snapshot = () => ({
      disposed: s.disposed,
      value: s.clock.value,
      running: s.clock.running,
      uniforms: ready && !s.disposed ? sourceInkSparkleUniforms(s) : null,
    });
    close(snapshot(), expected[0]);
    c.steps.forEach((op, i) => {
      if (op.kind === 'sample') s = tickSourceInkSparkle(s, op.time);
      else if (op.kind === 'resize') s = { ...s, size: op.size };
      else if (op.kind === 'ready') ready = true;
      // Confirm/cancel and mutable base color do not alter the Source Sparkle.
      close(snapshot(), expected[i + 1]);
    });
  },
);
it('uses distinct base/sparkle alpha weights, captured color/center and live resolution', () => {
  let s = sourceInkSparkle(1, [7, 12], [108, 48], '#1234561a', 1337);
  s = tickSourceInkSparkle(tickSourceInkSparkle(s, 0), 246.8);
  const before = sourceInkSparkleUniforms(s),
    after = sourceInkSparkleUniforms({ ...s, size: [208, 96] });
  expect(before[4]).toBe(1);
  expect(before[5]).toBe(1);
  expect(after.slice(0, 11)).toEqual(before.slice(0, 11));
  expect(after[11]).toBe(1 / 208);
  expect(after[12]).toBe(1 / 96);
  const later = sourceInkSparkleUniforms(tickSourceInkSparkle(s, 300));
  expect(later[4]).not.toBe(later[5]);
});
it('muted frames retain published phase and resume catches elapsed time', () => {
  let s = sourceInkSparkle(1, [7, 12], [108, 48], '#1234561a', 1337);
  s = tickSourceInkSparkle(tickSourceInkSparkle(s, 0), 25);
  const frozen = sourceInkSparkleUniforms(s);
  expect(sourceInkSparkleUniforms(tickSourceInkSparkle(s, 300, false))).toEqual(
    frozen,
  );
  expect(tickSourceInkSparkle(s, 618).disposed).toBe(true);
});
it('source reduced scale is applied to microseconds before seconds conversion', () => {
  const s = sourceInkSparkle(1, [7, 12], [108, 48], '#1234561a', 1337, true);
  expect(s.clock.seconds).toBe((617000 * 0.05) / 1000000);
});
it('compiles asynchronously once, retains shared result and only notifies live subscribers', async () => {
  const program = {},
    compile = jest.fn(() => program),
    error = jest.fn(),
    a = jest.fn(),
    b = jest.fn();
  const cache = createSourceSparkleProgram(compile, error);
  const off = cache.subscribe(a);
  cache.subscribe(b);
  cache.initialize();
  expect(compile).not.toHaveBeenCalled();
  expect(cache.getSnapshot()).toBeNull();
  off();
  await Promise.resolve();
  expect(compile).toHaveBeenCalledTimes(1);
  expect(a).not.toHaveBeenCalled();
  expect(b).toHaveBeenCalledTimes(1);
  expect(cache.getSnapshot()).toBe(program);
  expect(error).not.toHaveBeenCalled();
  cache.initialize();
  await Promise.resolve();
  expect(compile).toHaveBeenCalledTimes(1);
});
it.each(['null', 'throw'])(
  'keeps a failed program absent without replacing it with another ink: %s',
  async mode => {
    const error = jest.fn(),
      compile = jest.fn(() => {
        if (mode === 'throw') throw Error('compiler failure');
        return null;
      });
    const cache = createSourceSparkleProgram(compile, error);
    cache.initialize();
    await Promise.resolve();
    cache.initialize();
    await Promise.resolve();
    expect(compile).toHaveBeenCalledTimes(1);
    expect(cache.getSnapshot()).toBeNull();
    expect(error).toHaveBeenCalledTimes(1);
  },
);
