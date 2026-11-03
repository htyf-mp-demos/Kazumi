/** Source starts receiving before the first response byte and resets on each
 * delivered stream chunk. An observable header event starts this phase here.
 * Without a TCP-open event,the conservative24s pre-header guard cannot match
 * separate Source12s open/12s headers (and unlimited send). It stays an explicit
 * phase-unavailable adaptation,never a claimed Source phase.
 * Clock delivery/coalescing on real native runtimes is not accepted by tests. */
export class SourceReceiveClock {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private receivedHeaders = false;
  constructor(private expired: (phase: 'beforeHeaders' | 'receive') => void) {
    this.arm();
  }
  private arm() {
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        if (!this.stopped)
          this.expired(this.receivedHeaders ? 'receive' : 'beforeHeaders');
      },
      this.receivedHeaders ? 12000 : 24000,
    );
  }
  headers() {
    if (this.stopped || this.receivedHeaders) return;
    this.receivedHeaders = true;
    this.arm();
  }
  chunk() {
    if (this.receivedHeaders) this.arm();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
