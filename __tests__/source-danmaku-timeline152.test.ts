import cases from '../test-support/source-clock152/cases.json';
import results from '../test-support/source-clock152/results.json';
import {
  sourceDanmakuPlaybackSecond,
  sourceDanmakuStaggerDelay,
  danmakuPlaybackMicroseconds,
} from '@/utils/source-danmaku-timeline';

test.each(
  cases.timeline.map((c, index) => [c.id, c, results.timeline[index]] as const),
)(
  'matches actual Source Duration/offset/int64 result: %s',
  (_id, input, expected) => {
    const run = () =>
      sourceDanmakuPlaybackSecond(
        BigInt(input.positionUs),
        Number(input.offset),
      );
    if ('error' in expected) expect(run).toThrow();
    else {
      const result = run();
      expect(result === null ? null : String(result)).toBe(expected.second);
    }
  },
);
test.each(
  cases.stagger.map(
    (c, index) => [c.index, c.total, results.stagger[index].delay] as const,
  ),
)('matches original index%i / total%i delay: %i', (index, total, delay) => {
  expect(sourceDanmakuStaggerDelay(index, total)).toBe(delay);
});
test.each([
  [0, 0n],
  [0.000001, 1n],
  [-0.000001, -1n],
  [1.999999, 1999999n],
  [-0.0000009, 0n],
] as const)(
  'adapts RN double seconds %s to an explicit integer microsecond boundary',
  (seconds, microseconds) => {
    expect(danmakuPlaybackMicroseconds(seconds)).toBe(microseconds);
  },
);
