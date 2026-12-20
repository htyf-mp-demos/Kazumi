export type SourcePlayerTickState = {
  desktop: boolean;
  volumeSeeking: boolean;
  brightnessSeeking: boolean;
  playing: boolean;
  loading: boolean;
  hasHistory: boolean;
  canRecord: boolean;
  positionMs: number;
  durationMs: number;
  completed: boolean;
  nearEnd: boolean;
  hasNext: boolean;
  autoPlayNext: boolean;
};
type Ports = {
  isCurrent: () => boolean;
  syncPlaybackState: () => void;
  /** Optional platform ports are absent until a real corresponding service is
   * available. N7 PiP/audio and N1 Syncplay are not simulated by this timer. */
  updateAndroidPIPActions?: () => unknown;
  syncAudioServiceState?: () => void;
  emitDanmaku?: () => void;
  read: () => SourcePlayerTickState;
  applyExternalVolume?: () => void;
  readBrightness: () => Promise<number | undefined>;
  applyBrightness: (value: number) => void;
  updateHistory: (positionMs: number, durationMs: number) => void;
  restartFromBeginning: () => unknown;
  nextTitle: () => string | undefined;
  toast: (message: string) => void;
  onCancelForNext: () => void;
  changeEpisode: () => void;
  setSyncPlayCurrentPosition?: () => void;
  onAsyncError?: (error: unknown) => void;
};
/** One PlayerItem timer owns the complete Source callback order. Seek cancels
 * this timer, while already-scheduled danmaku Future.delayed work stays separate. */
export class SourcePlayerPeriodic {
  private timer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;
  constructor(private ports: Ports) {}
  get running() {
    return this.timer !== null;
  }
  pause() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
  restart() {
    this.pause();
    if (!this.disposed) this.timer = setInterval(() => this.tick(), 1000);
  }
  private tick() {
    const p = this.ports;
    if (this.disposed || !p.isCurrent()) return;
    p.syncPlaybackState();
    void p.updateAndroidPIPActions?.();
    p.syncAudioServiceState?.();
    p.emitDanmaku?.();
    let s = p.read();
    if (!s.volumeSeeking && s.desktop) p.applyExternalVolume?.();
    if (!s.desktop && !s.brightnessSeeking) {
      void p
        .readBrightness()
        .then(value => {
          if (value !== undefined && !this.disposed && p.isCurrent())
            p.applyBrightness(value);
        })
        .catch(error => p.onAsyncError?.(error));
    }
    s = p.read();
    if (s.playing && !s.loading && s.hasHistory && s.canRecord)
      p.updateHistory(s.positionMs, s.durationMs);
    s = p.read();
    if (s.completed && !s.loading) {
      if (s.nearEnd) void p.restartFromBeginning();
      else if (s.hasNext && s.autoPlayNext) {
        const title = p.nextTitle();
        if (title !== undefined) p.toast(`正在加载${title}`);
        this.pause();
        p.onCancelForNext();
        p.changeEpisode();
      }
    }
    p.setSyncPlayCurrentPosition?.();
  }
  dispose() {
    this.disposed = true;
    this.pause();
  }
}
