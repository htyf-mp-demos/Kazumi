import type { DanmakuEntry } from '@/utils/source-danmaku';
import {
  sourceDanmakuPlaybackSecond,
  sourceDanmakuStaggerDelay,
} from './source-danmaku-timeline';

export type SourceDanmakuPlayback = {
  positionMicroseconds: bigint;
  offsetSeconds: number;
  playing: boolean;
  buffering: boolean;
  enabled: boolean;
  current: boolean;
  generation: number;
  entriesAt: (second: number) => readonly DanmakuEntry[];
  sourceEnabled: (entry: DanmakuEntry) => boolean;
  colorEnabled: boolean;
  blocked: (entry: DanmakuEntry) => boolean;
};
/** PlayerItem owns a periodic timer and independent Future.delayed callbacks.
 * Neither callback deadlines nor the interval depend on canvas repaint polls. */
export class SourceDanmakuScheduler {
  private periodic: ReturnType<typeof setInterval> | null = null;
  private delayed = new Set<ReturnType<typeof setTimeout>>();
  private disposed = false;
  constructor(
    private read: () => SourceDanmakuPlayback,
    private emit: (entry: DanmakuEntry) => void,
    ownPeriodic = true,
  ) {
    if (ownPeriodic) this.restartPeriodic();
  }
  /** PlayerItem cancels this timer during interactive/direct seeks. Independent
   * Future.delayed deliveries keep their own playing/generation guards. */
  pausePeriodic() {
    if (this.periodic !== null) clearInterval(this.periodic);
    this.periodic = null;
  }
  restartPeriodic() {
    this.pausePeriodic();
    if (!this.disposed)
      this.periodic = setInterval(() => this.schedule(), 1000);
  }
  /** Called by the real PlayerItem clock when this scheduler is externally driven. */
  emitAtTick() {
    this.schedule();
  }
  private schedule() {
    const state = this.read();
    if (
      !state.current ||
      state.positionMicroseconds === 0n ||
      !state.playing ||
      !state.enabled
    )
      return;
    const second = sourceDanmakuPlaybackSecond(
      state.positionMicroseconds,
      state.offsetSeconds,
    );
    if (second === null) return;
    const entries = state.entriesAt(second);
    entries.forEach((entry, index) => {
      if (!state.sourceEnabled(entry)) return;
      const painted = {
        ...entry,
        color: state.colorEnabled ? entry.color : '#ffffff',
      };
      const generation = state.generation;
      const timer = setTimeout(
        () => {
          this.delayed.delete(timer);
          if (this.disposed) return;
          const live = this.read();
          if (
            !live.current ||
            !live.playing ||
            live.buffering ||
            !live.enabled ||
            live.generation !== generation ||
            live.blocked(painted)
          )
            return;
          this.emit(painted);
        },
        sourceDanmakuStaggerDelay(index, entries.length),
      );
      this.delayed.add(timer);
    });
  }
  /** A seek invalidates callbacks without restarting the ordinary item timer. */
  invalidate() {
    for (const timer of this.delayed) clearTimeout(timer);
    this.delayed.clear();
  }
  dispose() {
    this.disposed = true;
    this.pausePeriodic();
    this.invalidate();
  }
}
