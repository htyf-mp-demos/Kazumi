import { SourceDialogHandle } from './source-dialog-routes';
import { showSourceMessage } from './source-toast';
import { log } from './logger';
type TimerState = {
  active: boolean;
  remaining: number;
  minutes: number;
  ticks: number;
};
type DialogPort = {
  showExpiry: (
    handle: SourceDialogHandle<void>,
    repeat: () => void,
    onDismiss: () => void,
  ) => void;
  toast: (message: string) => void;
  error: (message: string, error: unknown) => void;
};
const nativeDialogs: DialogPort = {
  showExpiry: (handle, repeat, onDismiss) => {
    const { showSourceTimerExpiryDialog } =
      require('@/components/SourceTimedShutdownDialogs') as typeof import('@/components/SourceTimedShutdownDialogs');
    showSourceTimerExpiryDialog(handle, repeat, onDismiss);
  },
  toast: showSourceMessage,
  error: (message, error) => log(`${message}: ${String(error)}`, 'error'),
};
/** Original singleton periodic countdown. It advances by delivered ticks, not a
 * wall-clock deadline; the playback page owns cancellation on disposal. */
export class SourceTimedShutdownService {
  private timer: ReturnType<typeof setInterval> | undefined;
  private remaining = 0;
  private lastMinutes = 0;
  private onExpired: (() => void) | undefined;
  private expiry: SourceDialogHandle<void> | undefined;
  private state: TimerState = {
    active: false,
    remaining: 0,
    minutes: 0,
    ticks: 0,
  };
  private listeners = new Set<() => void>();
  constructor(private dialogs: DialogPort = nativeDialogs) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(key: 'remaining' | 'minutes' | 'ticks', value: number) {
    if (this.state[key] === value) return;
    this.state = {
      ...this.state,
      [key]: value,
      active: this.timer !== undefined,
    };
    this.listeners.forEach(listener => listener());
  }
  start(minutes: number, onExpired?: () => void) {
    this.cancel();
    if (minutes <= 0) return;
    this.lastMinutes = minutes;
    this.remaining = minutes * 60;
    this.set('remaining', this.remaining);
    this.set('minutes', minutes);
    this.onExpired = onExpired;
    this.timer = setInterval(() => {
      if (this.remaining > 0) {
        this.remaining--;
        this.set('remaining', this.remaining);
      }
      if (this.remaining <= 0) {
        clearInterval(this.timer);
        this.timer = undefined;
        this.set('minutes', 0);
        this.set('ticks', this.state.ticks + 1);
        try {
          this.onExpired?.();
        } catch (error) {
          this.dialogs.error(
            'TimedShutdownService: onExpired callback failed',
            error,
          );
        }
        this.showExpired();
      }
    }, 1000);
    // Source isActive is a derived Timer getter. Publish the completed start as
    // well as notifier changes so React subscribers observe that derived value.
    this.state = { ...this.state, active: true };
    this.listeners.forEach(listener => listener());
  }
  cancel() {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
    this.remaining = 0;
    this.onExpired = undefined;
    this.set('remaining', 0);
    this.set('minutes', 0);
    this.state = { ...this.state, active: false };
    this.expiry?.dismiss();
    this.expiry = undefined;
  }
  private showExpired() {
    if (this.expiry?.isActive) return;
    const handle = (this.expiry = new SourceDialogHandle<void>());
    this.dialogs.showExpiry(
      handle,
      () => {
        const callback = this.onExpired;
        this.start(this.lastMinutes, callback);
        this.dialogs.toast(`已重新开始 ${this.lastMinutes} 分钟定时`);
      },
      () => {
        if (this.expiry === handle) this.expiry = undefined;
      },
    );
  }
  confirmCustom(
    hours: number,
    minutes: number,
    onExpired: (() => void) | undefined,
    close: () => void,
  ) {
    const total = hours * 60 + minutes;
    if (total <= 0) {
      this.dialogs.toast('请选择有效的时间');
      return false;
    }
    close();
    this.start(total, onExpired);
    this.dialogs.toast(
      `已设置 ${this.formatMinutesToDisplay(total)} 后定时关闭`,
    );
    return true;
  }
  formatRemainingTime() {
    const seconds = this.state.remaining;
    if (seconds <= 0) return '00:00';
    return `${String(Math.trunc(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
  formatMinutesToDisplay(total: number) {
    const hours = Math.trunc(total / 60),
      minutes = total % 60;
    return hours > 0
      ? minutes > 0
        ? `${hours} 小时 ${minutes} 分钟`
        : `${hours} 小时`
      : `${minutes} 分钟`;
  }
}
export const sourceTimedShutdown = new SourceTimedShutdownService();
