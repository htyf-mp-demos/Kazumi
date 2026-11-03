/** Independent AVKit owner: survives player-route/episode changes just as the
 * original AppDelegate's separate AVPlayerViewController does. No history,
 * rate,seek or playback-state port is borrowed from the original item. */
export type SourceExternalVideoRequest = {
  id: number;
  uri: string;
  referer: string;
};
export class SourceExternalVideoOwner {
  private value: SourceExternalVideoRequest | null = null;
  private sequence = 0;
  private hosts = 0;
  private lease = 0;
  private listeners = new Set<() => void>();
  private reply: {
    resolve: () => void;
    reject: (error: Error) => void;
  } | null = null;
  getSnapshot = () => this.value;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(value: SourceExternalVideoRequest | null) {
    this.value = value;
    this.listeners.forEach(f => f());
  }
  attach() {
    this.hosts++;
    this.lease++;
    let detached = false;
    return () => {
      if (detached) return;
      detached = true;
      this.hosts--;
      const lease = ++this.lease;
      void Promise.resolve().then(() => {
        if (this.hosts === 0 && lease === this.lease)
          this.close(this.value?.id, new Error('External video host disposed'));
      });
    };
  }
  open(uri: string, referer: string): Promise<void> {
    if (this.hosts === 0)
      return Promise.reject(new Error('External video host unavailable'));
    if (this.value)
      return Promise.reject(
        new Error('External video is already opening or presented'),
      );
    const promise = new Promise<void>((resolve, reject) => {
      this.reply = { resolve, reject };
    });
    this.publish({ id: ++this.sequence, uri, referer });
    return promise;
  }
  current(id: number) {
    return this.value?.id === id;
  }
  willPresent(id: number) {
    if (!this.current(id)) return;
    const reply = this.reply;
    this.reply = null;
    reply?.resolve();
  }
  failed(id: number, error: Error) {
    if (!this.current(id)) return;
    if (this.reply) this.close(id, error);
  }
  close(
    id: number | undefined,
    error = new Error('External video dismissed before presentation'),
  ) {
    if (id === undefined || !this.current(id)) return;
    const reply = this.reply;
    this.reply = null;
    this.publish(null);
    reply?.reject(error);
  }
}
export const sourceExternalVideo = new SourceExternalVideoOwner();
