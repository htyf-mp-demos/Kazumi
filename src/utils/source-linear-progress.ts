/** Installed2024 LinearProgressIndicator painter:4pt gap ramps over the first
 *1%,4pt height/2pt stop radius, ordered track→stop→active. LTR app locale. */
export function sourceLinearDeterminate(width: number, value: number) {
  'worklet';
  const v = Math.max(0, Math.min(1, value)),
    gapFraction = ((4 / width) * Math.max(0, Math.min(0.01, v))) / 0.01,
    start = (v + gapFraction) * width;
  return {
    track: start < width ? { left: start, width: width - start } : null,
    stop: { left: width - 4, width: 4 },
    active: v > 0 ? { left: 0, width: v * width } : null,
  };
}
