/** Command fulfillment is not media completion. Await public onSeek, except
 * the iOS equal-position no-op detected in the public Float precision. Exact
 * CMTime equality and the playing snapshot/command race are not exposed by
 * VideoRef and remain native acceptance limits; see source-hud155/native-seek. */
export class PlayerSeekBridge {
  private pending: {
    target: number;
    resolve: () => void;
    reject: (error: Error) => void;
  } | null = null;
  private disposed = false;
  private failure: Error | null = null;
  get lastFailure() {
    return this.failure;
  }
  constructor(
    private readonly submit: (seconds: number) => void | Promise<void>,
    /** iOS RCTPlayerOperations skips equal CMTime targets without onSeek. */
    private readonly readPosition?: () => Promise<number>,
  ) {}
  activate() {
    this.disposed = false;
  }
  seek = (milliseconds: number): Promise<void> => {
    if (this.disposed) return Promise.reject(new Error('Playback disposed'));
    if (this.pending !== null)
      return Promise.reject(new Error('Native seek already pending'));
    return new Promise<void>((resolve, reject) => {
      const request = { target: milliseconds / 1000, resolve, reject };
      this.failure = null;
      this.pending = request;
      const submit = () => {
        if (this.pending !== request || this.disposed) return;
        try {
          // Installed Video.seek is async despite its void VideoRef typing.
          // Command rejection is failure; command fulfillment is not onSeek.
          void Promise.resolve(this.submit(request.target)).catch(error => {
            if (this.pending === request) this.fail(error);
          });
        } catch (e) {
          this.fail(e);
        }
      };
      if (!this.readPosition) submit();
      else {
        let position: Promise<number>;
        try {
          position = this.readPosition();
        } catch {
          submit();
          return;
        }
        void position.then(current => {
          if (this.pending !== request || this.disposed) return;
          // Native converts the Float target to a CMTime with scale 1000.
          // Match the native no-op in the precision of the public read. Float
          // cannot prove exact rational CMTime equality or an atomic pause/read;
          // those limits stay open. Never infer completion from progress/timeouts.
          // RCTVideoUtils.getCurrentTime also exposes Float, so compare in
          // that public precision after CoreMedia's positive-time truncation
          // to scale1000 (verified by native-seek/probe.swift).
          const nativeTarget = Math.fround(
            Math.trunc(Math.fround(request.target) * 1000) / 1000,
          );
          if (Number.isFinite(current) && current === nativeTarget) {
            this.pending = null;
            resolve();
          } else submit();
        }, submit);
      }
    });
  };
  acknowledge(seconds: number) {
    const p = this.pending;
    if (
      !p ||
      !Number.isFinite(seconds) ||
      Math.fround(seconds) !== Math.fround(p.target)
    )
      return false;
    this.pending = null;
    p.resolve();
    return true;
  }
  fail(error: unknown) {
    const p = this.pending;
    this.pending = null;
    if (p) {
      this.failure = error instanceof Error ? error : new Error(String(error));
      p.reject(this.failure);
    }
  }
  dispose() {
    this.disposed = true;
    this.fail(new Error('Playback disposed'));
  }
}
