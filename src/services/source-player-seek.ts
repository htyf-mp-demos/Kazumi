/** Original PlayerSeekController. Milliseconds cross this boundary; media
 * completion and player identity belong to the adapter, not a wall timer. */
export interface SourceSeekPlayer {
  seek(milliseconds: number): Promise<void>;
}
export interface SourceSeekPlayback {
  readonly mediaPlayer: SourceSeekPlayer | null;
  currentPosition: number;
  readonly duration: number;
  readonly playerPlaying: boolean;
  isCurrentPlayer(player: SourceSeekPlayer): boolean;
}
type Session = {
  pauseCompleted: Promise<void>;
  initialPosition: number;
  wasPlaying: boolean;
  preventResume?: boolean;
  player: SourceSeekPlayer | null;
  target: number;
  completion?: Promise<boolean>;
};
export class SourcePlayerSeekController {
  private tail: Promise<unknown> = Promise.resolve();
  private interactive: Session | null = null;
  constructor(
    private readonly ports: {
      playback: SourceSeekPlayback;
      clearDanmaku: () => void;
      pause: (enableSync: boolean) => Promise<void>;
      play: (enableSync: boolean) => Promise<void>;
      onSeekCompleted: (enableSync: boolean) => Promise<void>;
      warn: (error: unknown) => void;
    },
  ) {}
  get hasActiveInteractiveSeek() {
    return this.interactive !== null;
  }
  private normalize(value: number) {
    let ms = Math.max(0, Math.trunc(value));
    if (this.ports.playback.duration > 0)
      ms = Math.min(ms, Math.trunc(this.ports.playback.duration));
    return ms;
  }
  seekTo(target: number, enableSync = true): Promise<void> {
    const { playback: p } = this.ports,
      player = p.mediaPlayer;
    if (player === null) return Promise.resolve();
    const normalized = this.normalize(target);
    p.currentPosition = normalized;
    this.ports.clearDanmaku();
    const action = async () => {
      if (!p.isCurrentPlayer(player)) return;
      try {
        await player.seek(normalized);
      } catch {
        return;
      }
      if (!p.isCurrentPlayer(player)) return;
      try {
        await this.ports.onSeekCompleted(enableSync);
      } catch (e) {
        this.ports.warn(e);
      }
    };
    const result = this.tail.catch(() => {}).then(action);
    this.tail = result;
    return result;
  }
  seekBy(offset: number, enableSync = true) {
    return this.seekTo(
      this.ports.playback.currentPosition + offset,
      enableSync,
    );
  }
  beginInteractiveSeek() {
    const p = this.ports.playback,
      previous = this.interactive;
    const initial = p.currentPosition;
    const wasPlaying =
      previous !== null && this.isCurrent(previous)
        ? previous.wasPlaying
        : p.playerPlaying;
    const player = p.mediaPlayer;
    this.interactive = {
      pauseCompleted: this.ports.pause(false),
      initialPosition: initial,
      wasPlaying,
      player,
      target: initial,
    };
  }
  updateInteractiveSeek(target: number) {
    const s = this.interactive;
    if (s === null || !this.isCurrent(s) || s.completion !== undefined)
      return false;
    s.target = this.normalize(target);
    this.ports.playback.currentPosition = s.target;
    return true;
  }
  finishInteractiveSeek(cancelled = false): Promise<boolean> {
    const s = this.interactive;
    if (s === null) return Promise.resolve(false);
    return (s.completion ??= this.finish(s, cancelled));
  }
  // Background pause takes precedence over a pending native seek acknowledgement.
  preventInteractiveResume() {
    if (this.interactive) this.interactive.preventResume = true;
  }
  invalidateInteractiveSeek() {
    this.interactive = null;
  }
  private isCurrent(s: Session) {
    return (
      this.interactive === s && this.ports.playback.mediaPlayer === s.player
    );
  }
  private async finish(s: Session, cancelled: boolean) {
    try {
      if (!this.isCurrent(s)) return false;
      if (cancelled) this.ports.playback.currentPosition = s.initialPosition;
      await s.pauseCompleted;
      if (!this.isCurrent(s)) return false;
      if (!cancelled) {
        await this.seekTo(s.target);
        if (!this.isCurrent(s)) return false;
      }
      if (!s.preventResume && (!cancelled || s.wasPlaying)) await this.ports.play(false);
      return this.isCurrent(s);
    } finally {
      if (this.interactive === s) this.interactive = null;
    }
  }
}
