/** Skeletonizer 2.1.3 lineToRect; consumes actual SkParagraph line metrics. */
export function skeletonTextRect(
  line: {
    ascent: number;
    descent: number;
    height: number;
    left: number;
    width: number;
    baseline: number;
    lineNumber: number;
  },
  count: number,
  paragraphWidth: number,
) {
  const size = line.ascent - line.descent,
    descent = line.ascent >= line.height ? 0 : size * 0.2;
  const justify =
    (Math.round(line.left) === 0 ||
      Math.round(line.left + line.width) === paragraphWidth) &&
    count > 1 &&
    line.lineNumber < count - 1;
  return {
    x: justify ? 0 : line.left,
    y: line.baseline - size,
    width: justify ? paragraphWidth : line.width,
    height: size + descent,
  };
}
