import type { DanmakuEntry } from '@/services/danmaku';
export type ScheduledDanmaku = DanmakuEntry & {
  key: string;
  row: number;
  textWidth: number;
};
/** 在完整时间轴上分配稳定轨道；较快弹幕追上前一条时换道，密集时丢弃而不叠字。 */
export function scheduleDanmaku(
  entries: DanmakuEntry[],
  width: number,
  rows: number,
  fontSize: number,
  duration: number,
): ScheduledDanmaku[] {
  const lanes = new Map<DanmakuEntry['type'], ScheduledDanmaku[]>();
  const result: ScheduledDanmaku[] = [];
  for (const [index, e] of entries.entries()) {
    const textWidth = Math.max(
      fontSize,
      Array.from(e.text).reduce(
        (sum, c) => sum + (/[\u0000-\u007f]/.test(c) ? 0.58 : 1),
        0,
      ) * fontSize,
    );
    const type = e.type;
    let slots = lanes.get(type);
    if (!slots) {
      slots = [];
      lanes.set(type, slots);
    }
    let row = -1;
    for (let r = 0; r < Math.max(1, rows); r++) {
      const prev = slots[r];
      if (!prev || e.time - prev.time >= duration) {
        row = r;
        break;
      }
      if (type !== 1) continue;
      const delta = e.time - prev.time;
      const oldSpeed = (width + prev.textWidth) / duration;
      const speed = (width + textWidth) / duration;
      const tail = width - oldSpeed * delta + prev.textWidth;
      if (
        tail + 12 <= width &&
        (speed <= oldSpeed || width - speed * (duration - delta) >= 12)
      ) {
        row = r;
        break;
      }
    }
    if (row < 0) continue;
    const item = { ...e, key: `${index}:${e.time}`, row, textWidth };
    slots[row] = item;
    result.push(item);
  }
  return result;
}
export function activeDanmaku(
  entries: ScheduledDanmaku[],
  time: number,
  duration: number,
) {
  let low = 0,
    high = entries.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (entries[mid].time <= time - duration) low = mid + 1;
    else high = mid;
  }
  const result: ScheduledDanmaku[] = [];
  for (let i = low; i < entries.length && entries[i].time <= time; i++)
    result.push(entries[i]);
  return result;
}
