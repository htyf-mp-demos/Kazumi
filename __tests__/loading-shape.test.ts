import {
  LOADING_CLOCK_MS,
  loadingShapeMotion,
  loadingShapePath,
} from '@/components/loading-shape';
import frames from '../test-support/source-loading-expressive/frames.json';

it.each(frames)('matches original Dart morph and spin at $ms ms', frame => {
  const motion = loadingShapeMotion(frame.ms);
  expect(motion.progress).toBeCloseTo(frame.progress, 12);
  expect(motion.degrees).toBeCloseTo(frame.degrees, 10);
  const points = loadingShapePath(frame.ms)
    .match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!
    .map(Number);
  expect(points).toHaveLength(frame.count);
  const sample = [...points.slice(0, 14), ...points.slice(-14)];
  sample.forEach((coordinate, index) =>
    expect(coordinate).toBeCloseTo(frame.sample[index], 8),
  );
});

it('rolls the clock over when both shape and spin repeat', () => {
  // Compare well inside the first interval to avoid double rounding at the boundary.
  const ms = 73;
  expect(loadingShapeMotion(LOADING_CLOCK_MS + ms).degrees % 360).toBeCloseTo(
    loadingShapeMotion(ms).degrees % 360,
    7,
  );
  expect(loadingShapeMotion(LOADING_CLOCK_MS + ms).index).toBe(
    loadingShapeMotion(ms).index,
  );
});
