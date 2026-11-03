import { useSettingsStore } from '@/stores/settings-store';
import { showSourceToast } from '@/services/source-toast';
import { log } from '@/services/logger';
import { parseSourceSyncplayEndpoint } from '@/utils/source-syncplay-ui';
export type SourceSyncplaySnapshot = {
  hasSession: boolean;
  room: string;
  rtt: number;
  username?: string;
};
export type SourceSyncplayConnection = {
  disconnect: () => Promise<void>;
  sendChatMessage: (message: string) => Promise<void>;
};
export type SourceSyncplayTransport = (options: {
  host: string;
  port: number;
  tls: boolean;
  room: string;
  username: string;
  signal: AbortSignal;
  onRtt: (ms: number) => void;
}) => Promise<SourceSyncplayConnection>;
/** A connection attempt is observable before the socket opens,as in Source.
 * The production boundary rejects when TCP/STARTTLS is unavailable (N1); it
 * never returns a fabricated room,latency,client or successful join. */
export class SourceSyncplayUiController {
  private state: SourceSyncplaySnapshot = {
    hasSession: false,
    room: '',
    rtt: 0,
  };
  private listeners = new Set<() => void>();
  private revision = 0;
  private closed = false;
  private attempt: AbortController | null = null;
  private connection: SourceSyncplayConnection | null = null;
  constructor(
    private transport: SourceSyncplayTransport = async () => {
      throw new Error('宿主尚未开放 Syncplay TCP / STARTTLS 传输');
    },
  ) {}
  get isDisposed() {
    return this.closed;
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(state: SourceSyncplaySnapshot) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }
  async createRoom(room: string, username: string) {
    if (this.closed) return;
    const revision = ++this.revision,
      old = this.connection;
    this.connection = null;
    this.attempt?.abort();
    this.attempt = null;
    this.publish({ hasSession: false, room: '', rtt: 0 });
    await old?.disconnect();
    if (this.closed || revision !== this.revision) return;
    const endpoint = useSettingsStore.getState().settings.syncPlayEndPoint,
      parsed = parseSourceSyncplayEndpoint(endpoint);
    if (!parsed) {
      showSourceToast({ message: `SyncPlay: 服务器地址不合法 ${endpoint}` });
      return;
    }
    const attempt = new AbortController();
    this.attempt = attempt;
    this.publish({ hasSession: true, room: '', rtt: 0 });
    const current = () =>
      !this.closed && revision === this.revision && this.attempt === attempt;
    try {
      const connection = await this.transport({
        host: parsed.host,
        port: parsed.port,
        tls: parsed.official,
        room,
        username,
        signal: attempt.signal,
        onRtt: rtt => {
          if (current()) this.publish({ ...this.state, rtt });
        },
      });
      if (!current()) {
        await connection.disconnect();
        return;
      }
      this.connection = connection;
      this.publish({ ...this.state, hasSession: true, room, username });
      // TODO(htyf-native N1): full Source protocol events,room/file/chat and
      // playback sync require a real transport; this UI port alone is not parity.
    } catch (error) {
      if (!current()) return;
      this.connection = null;
      this.attempt = null;
      this.publish({ hasSession: false, room: '', rtt: 0 });
      log(`SyncPlay: error ${String(error)}`, 'error');
      showSourceToast({
        message: `SyncPlay: 连接失败 ${error instanceof Error ? error.message : String(error)}`,
        duration: 5000,
      });
    }
  }
  async exitRoom() {
    ++this.revision;
    const connection = this.connection;
    this.connection = null;
    this.attempt?.abort();
    this.attempt = null;
    this.publish({ hasSession: false, room: '', rtt: 0 });
    await connection?.disconnect();
  }
  async sendChatMessage(message: string) {
    if (!this.connection) throw new Error('Syncplay transport unavailable');
    try {
      await this.connection.sendChatMessage(message);
    } catch (error) {
      log(`SyncPlay: chat failed ${String(error)}`, 'warning');
    }
  }
  async dispose() {
    this.closed = true;
    await this.exitRoom();
    this.listeners.clear();
  }
}
