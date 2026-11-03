const minimum = -0x8000000000000000n;
const maximum = 0x7fffffffffffffffn;
function boundedInteger(value: number) {
  if (!Number.isFinite(value))
    throw new Error('Unsupported operation: Infinity or NaN toInt');
  const integer = BigInt(value);
  return integer < minimum ? minimum : integer > maximum ? maximum : integer;
}
/** RN reports seconds as a double. Adapt it explicitly to Duration's signed
 * microseconds; the Source timeline below consumes that integer boundary. */
export function danmakuPlaybackMicroseconds(seconds: number) {
  return boundedInteger(Math.trunc(seconds * 1_000_000));
}
function offsetMilliseconds(seconds: number) {
  const value = seconds * 1000;
  if (!Number.isFinite(value))
    throw new Error('Unsupported operation: Infinity or NaN round');
  const truncated = Math.trunc(value);
  // Dart double.round breaks ties away from zero, including negative halves.
  const rounded =
    truncated + (Math.abs(value - truncated) >= 0.5 ? Math.sign(value) : 0);
  return boundedInteger(rounded);
}
/** Original Duration truncation, int64 subtraction and constructor overflow. */
export function sourceDanmakuPlaybackSecond(
  positionMicroseconds: bigint,
  offsetSeconds: number,
): number | null {
  const milliseconds = BigInt.asIntN(64, positionMicroseconds) / 1000n;
  const sourceMilliseconds = BigInt.asIntN(
    64,
    milliseconds - offsetMilliseconds(offsetSeconds),
  );
  if (sourceMilliseconds < 0n) return null;
  return Number(BigInt.asIntN(64, sourceMilliseconds * 1000n) / 1_000_000n);
}
/** index/total come from an actual JS array and are in the exact integer range. */
export function sourceDanmakuStaggerDelay(index: number, total: number) {
  return total <= 0 ? 0 : Math.trunc((index * 1000) / total);
}
