/** Source PlayerController volume gesture + playback.updateVolume. Percent is
 * kept precise independently of its integer-throttled observable display. */
export class SourceVolumeGesture {
  private precise = -1;
  private pending: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private seeking = false;
  constructor(
    private readonly ports: {
      getVolume: () => number;
      setVolume: (percent: number) => void;
      sync: (percent: number) => Promise<void>;
      finished?: (percent: number) => void;
    },
  ) {}
  activate() {
    this.disposed = false;
  }
  get isSeeking() {
    return this.seeking;
  }
  begin() {
    this.seeking = true;
    this.precise = -1;
  }
  externalChanged() {
    this.precise = -1;
  }
  cancelPendingSync() {
    // Source _releasePlaybackResources cancels this timer at every init,
    // while the controller's observable/precise volume values survive. An
    // abandoned gesture must not suppress later hardware-volume events.
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.seeking = false;
  }
  update(delta: number, viewportHeight: number) {
    if (this.disposed) return;
    const base = this.precise >= 0 ? this.precise : this.ports.getVolume();
    this.setDuringGesture(base - delta / (viewportHeight * 0.03));
  }
  setDuringGesture(value: number) {
    if (this.disposed) return;
    this.pending = Math.max(0, Math.min(100, value));
    this.precise = this.pending;
    if (Math.trunc(this.ports.getVolume()) !== Math.trunc(this.pending))
      this.ports.setVolume(this.pending);
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      const volume = this.pending;
      if (volume !== null && !this.disposed) void this.ports.sync(volume);
    }, 80);
  }
  async finish() {
    if (this.disposed) return;
    this.seeking = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const volume = this.pending;
    this.pending = null;
    if (volume !== null) this.ports.setVolume(volume);
    this.precise = -1;
    const resolved = volume ?? this.ports.getVolume();
    await this.ports.sync(resolved);
    if (!this.disposed) this.ports.finished?.(resolved);
  }
  dispose() {
    this.disposed = true;
    this.seeking = false;
    this.cancelPendingSync();
    this.pending = null;
  }
}
