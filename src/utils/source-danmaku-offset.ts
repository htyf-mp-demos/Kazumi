function round(value: number) {
  if (!Number.isFinite(value))
    throw new Error('Unsupported operation: Infinity or NaN round');
  const n = Math.trunc(value);
  return n + (Math.abs(value - n) >= 0.5 ? Math.sign(value) : 0);
}
export function normalizeDanmakuTimeOffset(value: number) {
  return Math.max(-180, Math.min(180, round(value)));
}
export function formatDanmakuOffsetDuration(value: number) {
  const seconds = round(Math.abs(value));
  return `${String(Math.trunc(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
export function formatDanmakuTimeOffset(value: number) {
  return value === 0
    ? '无偏移'
    : `${value > 0 ? '延后' : '提前'} ${formatDanmakuOffsetDuration(value)}`;
}
