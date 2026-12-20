import { sourceTrim } from '@/utils/source-string';
export type SourceDanmakuDestination = 'chatRoom' | 'remoteDanmaku';
export type SourceCanvasContent = {
  text: string;
  color?: string;
  type?: 1 | 4 | 5;
  selfSend?: boolean;
  isColorful?: boolean;
  extra?: number;
};
/** Boundaries are live getters: timer expiry, app/route focus and playback can
 * change while the original destination sheet is awaiting its result. */
export type SourceComposerPorts = {
  isCurrent: () => boolean;
  expiryTicks: () => number;
  hasSession: () => boolean;
  playing: () => boolean;
  pauseOnEdit: () => boolean;
  lifecycleResumed: () => boolean;
  routeCurrent: () => boolean;
  pause: () => void;
  play: () => void;
  unfocus: () => void;
  focusKeyboard: () => void;
  chooseDestination: () => Promise<SourceDanmakuDestination | null>;
  hasData: () => boolean;
  room: () => string;
  username: () => string | null | undefined;
  addCanvas: (content: SourceCanvasContent) => void;
  sendChat: (message: string) => void | Promise<void>;
  clearText: () => void;
  toast: (message: string) => void;
  now: () => number;
  reportAsyncError?: (error: unknown) => void;
};
/** Original PlayerItemPanel submit/focus/pause ownership. Captured message stays
 * untrimmed. No dataset write, remote send API or automatic resume on disposal. */
export class SourceDanmakuComposer {
  private pauseTick: number | null = null;
  private holdResume = false;
  private focused = false;
  private disposed = false;
  constructor(private ports: SourceComposerPorts) {}
  get ownsPause() {
    return this.pauseTick === this.ports.expiryTicks();
  }
  get hasFocus() {
    return this.focused;
  }
  get consumesOutsideTap() {
    return this.focused && this.ownsPause;
  }
  private get current() {
    return !this.disposed && this.ports.isCurrent();
  }
  private get canResume() {
    return (
      this.ownsPause &&
      !this.holdResume &&
      this.ports.lifecycleResumed() &&
      this.ports.routeCurrent()
    );
  }
  focusChanged(focused: boolean) {
    this.focused = focused;
    if (!this.current || this.ports.hasSession()) return;
    if (focused) {
      if (this.ports.pauseOnEdit() && this.ports.playing()) {
        this.pauseTick = this.ports.expiryTicks();
        this.ports.pause();
      }
    } else if (this.canResume) {
      this.pauseTick = null;
      this.ports.play();
    }
  }
  private unfocus() {
    this.ports.unfocus();
    this.focusChanged(false);
  }
  outsideTap() {
    if (!this.current || !this.focused) return false;
    const consume = this.consumesOutsideTap;
    this.unfocus();
    this.ports.focusKeyboard();
    return consume;
  }
  async submit(message: string) {
    if (!this.current || this.holdResume) return;
    this.holdResume = true;
    let destination: SourceDanmakuDestination | null;
    try {
      this.unfocus();
      if (sourceTrim(message).length === 0) {
        this.ports.toast('弹幕内容为空');
        return;
      }
      destination = await this.ports.chooseDestination();
    } finally {
      this.holdResume = false;
      this.focusChanged(this.focused);
    }
    if (!this.current || destination === null) return;
    this.ports.focusKeyboard();
    if (!this.ports.hasData()) {
      this.ports.toast('当前剧集不支持弹幕发送的说');
      return;
    }
    if (message.length > 100) {
      this.ports.toast('弹幕内容过长');
      return;
    }
    if (destination === 'chatRoom') {
      if (this.ports.room().length === 0) {
        this.ports.toast('你还没有加入一起看，无法发送聊天室弹幕');
        return;
      }
      const sender = this.ports.username() ?? '我';
      this.ports.addCanvas({
        text: `${sender}：${message}`,
        color: '#ff9800',
        isColorful: true,
        type: 4,
        extra: this.ports.now(),
      });
      const pending = this.ports.sendChat(message);
      if (pending)
        void pending.catch(error => this.ports.reportAsyncError?.(error));
    } else this.ports.addCanvas({ text: message, selfSend: true });
    this.ports.clearText();
  }
  dispose() {
    this.disposed = true;
  }
}

/** Media/session ports supplied by the concrete current VideoPlayer. */
export type SourceComposerPlayback = Pick<
  SourceComposerPorts,
  | 'playing'
  | 'pause'
  | 'play'
  | 'hasData'
  | 'routeCurrent'
  | 'hasSession'
  | 'room'
  | 'username'
  | 'addCanvas'
  | 'sendChat'
>;
