import shape from '@/content/loading-morphs.json';

// 18,200 ms repeats the seven-shape sequence and its accumulated quarter turns.
// 4,666 ms repeats the steady spin. Their least common multiple resets both.
export const LOADING_CLOCK_MS = 42_460_600;

/** Samples the original underdamped spring and accumulated spin at elapsed milliseconds. */
export function loadingShapeMotion(milliseconds: number) {
  'worklet';
  const time = milliseconds / 1000;
  const step = Math.floor(time / 0.65);
  const elapsed = time - step * 0.65;
  const decay = 0.6 * Math.sqrt(200);
  const frequency = 0.8 * Math.sqrt(200);
  const progress =
    1 -
    Math.exp(-decay * elapsed) *
      (Math.cos(frequency * elapsed) +
        (decay / frequency) * Math.sin(frequency * elapsed));
  return {
    index: step % shape.morphs.length,
    progress,
    degrees: ((step + 1 + progress) / 4 + time / 4.666) * 360,
  };
}

/** The source uses Skia's control-point bounds to center each interpolated path. */
export function loadingShapePath(milliseconds: number) {
  'worklet';
  const { index, progress } = loadingShapeMotion(milliseconds);
  const [from, to] = shape.morphs[index];
  const coordinates: number[] = [];
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (let cubic = 0; cubic < from.length; cubic++) {
    // Path.moveTo supplies the first anchor. A cubic appends two controls and an end.
    for (let point = cubic === 0 ? 0 : 2; point < 8; point += 2) {
      const x = Math.fround(
        from[cubic][point] * (1 - progress) + to[cubic][point] * progress,
      );
      const y = Math.fround(
        from[cubic][point + 1] * (1 - progress) +
          to[cubic][point + 1] * progress,
      );
      coordinates.push(x, y);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  let path = '';
  for (let i = 0; i < coordinates.length; i += 2) {
    if (i === 0) path += 'M';
    else if ((i - 2) % 6 === 0) path += 'C';
    path += `${0.5 + (coordinates[i] - centerX) * shape.scale} ${0.5 + (coordinates[i + 1] - centerY) * shape.scale} `;
  }
  return path + 'Z';
}
