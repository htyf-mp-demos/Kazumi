/** Source defaults and retained controller lifetime. Only measurements actually
 * exposed by the current native player are populated. MPV parameter/playlist/
 * track/bitrate streams have no equivalent SDK callback (N7); never substitute
 * network bandwidth, JSON track arrays or global application diagnostics. */
export type SourcePlayerDebugSnapshot = {
  url: string;
  width: number;
  height: number;
  videoParams: string;
  audioParams: string;
  playlist: string;
  audioTracks: string;
  videoTracks: string;
  audioBitrate: string;
  videoBitrate: string;
  logs: readonly string[];
};
export class SourcePlayerDebug {
  private state: SourcePlayerDebugSnapshot = {
    url: '',
    width: 0,
    height: 0,
    videoParams: '',
    audioParams: '',
    playlist: '',
    audioTracks: '',
    videoTracks: '',
    audioBitrate: '',
    videoBitrate: '',
    logs: [],
  };
  private listeners = new Set<() => void>();
  private alive = true;
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(value: Partial<SourcePlayerDebugSnapshot>) {
    if (!this.alive) return;
    this.state = { ...this.state, ...value };
    this.listeners.forEach(listener => listener());
  }
  beginPlayback(url: string) {
    this.publish({ url, width: 0, height: 0, logs: [] });
  }
  resolution(width: number, height: number) {
    this.publish({ width, height });
  }
  appendNativeLog(raw: string) {
    this.publish({ logs: [...this.state.logs, raw] });
  }
  dispose() {
    this.alive = false;
    this.listeners.clear();
  }
}
