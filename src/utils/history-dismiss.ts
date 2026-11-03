/** Flutter Dismissible defaults in Source HistoryRecordTile (LTR, endToStart). */
export function historyDismissRelease(
  progress: number,
  vx: number,
  vy: number,
) {
  if (progress >= 1) return { target: 1 as const, duration: 0 };
  if (
    progress > 0 &&
    Math.abs(vx) >= 700 &&
    Math.abs(vx) - Math.abs(vy) >= 400
  ) {
    return {
      target: (vx < 0 ? 1 : 0) as 0 | 1,
      velocity: ((vx < 0 ? 1 : -1) * Math.abs(vx)) / 300,
    };
  }
  const target = progress > 0.4 ? 1 : 0;
  return { target, duration: Math.abs(target - progress) * 200 };
}
