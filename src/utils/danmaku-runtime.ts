import { sourceDanmakuCanvasType } from '@/utils/source-danmaku';
import type { SourceCanvasContent } from '@/services/source-danmaku-composer';
import type { DanmakuEntry } from '@/services/danmaku';

export type LiveDanmaku = Omit<DanmakuEntry, 'type'> &
  SourceCanvasContent & {
    type: 1 | 4 | 5;
    key: string;
    row: number;
    textWidth: number;
    progress: number;
    elapsed: number;
    useSystemFont?: boolean;
  };
export type DanmakuRuntimeOptions = {
  width: number;
  rows: number;
  duration: number;
  rate: number;
  followSpeed: boolean;
  massive: boolean;
  useSystemFont?: boolean;
  safeArea?: boolean;
};
/** Source canvas movement uses elapsed wall time; only scrolling follows playback speed. */
export class DanmakuRuntime {
  items: LiveDanmaku[] = [];
  private nextId = 0;
  clear() {
    this.clearVisible();
  }
  /** CanvasController.clear leaves PlayerItem's delayed callbacks scheduled. */
  clearVisible() {
    this.items = [];
  }
  clearType(type: 1 | 4 | 5) {
    this.items = this.items.filter(item => item.type !== type);
  }
  rebuildGlyphs(width: number, measure: (text: string) => number) {
    for (const item of this.items) {
      const x = width - item.progress * (width + item.textWidth);
      item.textWidth = measure(item.text) + (item.selfSend ? 4 : 0);
      item.progress = (width - x) / (width + item.textWidth);
      // Pinned canvas_danmaku redraw omits fontFamily when regenerating an
      // invalidated image. Newly admitted items still use the original family.
      item.useSystemFont = true;
    }
  }
  advance(
    milliseconds: number,
    playing: boolean,
    options: DanmakuRuntimeOptions,
  ) {
    if (!playing) {
      return;
    }
    const delta = milliseconds / 1000;
    for (const item of this.items) {
      item.elapsed += delta;
      item.progress +=
        (delta / Math.max(0.01, options.duration)) *
        (options.followSpeed ? options.rate : 1);
    }
    this.items = this.items.filter(item =>
      item.type === 1 ? item.progress < 1 : item.elapsed < 5,
    );
  }
  /** Canvas admission is called at the individual timer deadline. */
  add(
    raw: DanmakuEntry & Omit<SourceCanvasContent, 'type'>,
    options: DanmakuRuntimeOptions,
    measure: (text: string) => number,
    random = Math.random,
  ) {
    const entry = {
      ...raw,
      type: sourceDanmakuCanvasType(raw.type),
    };
    const textWidth = measure(entry.text) + (entry.selfSend ? 4 : 0);
    let row = -1;
    for (let candidate = 0; candidate < options.rows; candidate++) {
      if (entry.type === 4 && options.safeArea !== false && candidate <= 1)
        continue;
      const occupied = this.items.filter(
        item => item.row === candidate && item.type === entry.type,
      );
      const available =
        entry.type !== 1
          ? !occupied.length
          : occupied.every(item => {
              const x =
                options.width -
                item.progress * (options.width + item.textWidth);
              if (x + item.textWidth > options.width) return false;
              return (
                item.textWidth >= textWidth ||
                1 - (options.width - x) / (item.textWidth + options.width) <=
                  options.width / (options.width + textWidth)
              );
            });
      if (available) {
        row = candidate;
        break;
      }
    }
    if (row < 0 && entry.selfSend && entry.type === 1 && options.rows > 0)
      row = 0;
    if (row < 0 && options.massive && entry.type === 1 && options.rows > 0)
      row = Math.floor(random() * options.rows);
    if (row >= 0)
      this.items.push({
        ...entry,
        key: String(this.nextId++),
        row,
        textWidth,
        progress: 0,
        elapsed: 0,
        useSystemFont: options.useSystemFont,
      });
  }
}
