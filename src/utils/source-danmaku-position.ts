import type { DanmakuEntry } from './source-danmaku';

/** Flutter 2.5.0 emits entries in [previous, position) on each position event. */
export class SourceDanmakuPosition {
  constructor(private previous: number) {}

  reset(position: number) {
    this.previous = position;
  }

  advance(position: number, rate: number) {
    if (!Number.isFinite(position)) return null;
    const from = this.previous;
    const step = position - from;
    const jumped = Math.abs(step) > 1.5 * rate;
    if (!jumped && step <= 0) return null;
    this.reset(position);
    return { from, to: position, jumped };
  }
}

export function sourceDanmakuBetween(
  sorted: readonly DanmakuEntry[],
  from: number,
  to: number,
  offset: number,
) {
  const firstAt = (time: number) => {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (sorted[mid].time < time) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  return sorted.slice(firstAt(from - offset), firstAt(to - offset));
}
