// Copyright 2014 The Flutter Authors. BSD-3-Clause; see docs/licenses/flutter.txt.
// Tooltip adaptation; native/gesture/paint boundaries remain explicit.
import { SOURCE_TOOLTIP_FLUTTER_NOTICE } from '@/content/source-tooltip-notices';

export type SourceTooltipStatus =
  | 'dismissed'
  | 'forward'
  | 'reverse'
  | 'completed';
export type SourceTooltipTimer = {
  readonly isActive: boolean;
  cancel: () => void;
};
export type SourceTooltipOptions = {
  message: string | null;
  hoverDelay: number;
  touchDelay: number;
  dismissDelay: number;
  enableTapToDismiss: boolean;
  enableFeedback: boolean;
};
export interface SourceTooltipPorts {
  timer(delay: number, callback: () => void): SourceTooltipTimer;
  animation: {
    status(): SourceTooltipStatus;
    forward(): void;
    reverse(): void;
    dispose(): void;
  };
  overlay(showing: boolean): void;
  drop(): void;
  announce(message: string): void;
  feedback(kind: 'tap' | 'longPress'): void;
  triggered(): void;
}
/** RawTooltip's opened list is application-wide. Each owner still inserts its
 * visual entry in its own route's overlay, below later routes. */
export class SourceTooltipRegistry {
  readonly owners = new Set<SourceTooltipController>();
  readonly opened: SourceTooltipController[] = [];
  dismissAll() {
    if (!this.opened.length) return false;
    for (const owner of [...this.opened]) owner.dismiss();
    return true;
  }
  pointerEvent(pointer: number | string, down = true) {
    for (const owner of this.owners) owner.globalPointer(pointer, down);
  }
}
/** Port of RawTooltip's scheduling/state transitions. Gesture recognition,
 * animation frames, overlay geometry and native semantics are explicit ports. */
export class SourceTooltipController {
  static readonly thirdPartyNotices = SOURCE_TOOLTIP_FLUTTER_NOTICE;
  readonly hover = new Set<number>();
  primaryPointer: number | string | null = null;
  private timer: SourceTooltipTimer | null = null;
  private previousStatus: SourceTooltipStatus = 'dismissed';
  private alive = true;
  constructor(
    private readonly registry: SourceTooltipRegistry,
    private readonly options: () => SourceTooltipOptions,
    private readonly ports: SourceTooltipPorts,
  ) {
    registry.owners.add(this);
  }
  get mounted() {
    return this.alive;
  }
  get timerActive() {
    return this.timer?.isActive ?? false;
  }
  statusChanged(status: SourceTooltipStatus) {
    if (!this.alive) return;
    const wasDismissed = this.previousStatus === 'dismissed',
      dismissed = status === 'dismissed';
    if (!wasDismissed && dismissed) {
      const at = this.registry.opened.indexOf(this);
      if (at >= 0) this.registry.opened.splice(at, 1);
      this.ports.overlay(false);
    } else if (wasDismissed && !dismissed) {
      this.ports.overlay(true);
      this.registry.opened.push(this);
      this.ports.announce(this.options().message ?? '');
    }
    this.previousStatus = status;
  }
  private clearTimer() {
    this.timer?.cancel();
    this.timer = null;
  }
  private show(delay: number, touchDelay?: number) {
    if (!this.alive) return;
    const show = () => {
      if (!this.alive) return;
      this.ports.animation.forward();
      this.clearTimer();
      this.timer =
        touchDelay === undefined
          ? null
          : this.ports.timer(touchDelay, () => this.ports.animation.reverse());
    };
    if (this.ports.animation.status() === 'dismissed' && delay > 0) {
      this.clearTimer();
      this.timer = this.ports.timer(delay, show);
    } else show();
  }
  dismiss(delay = 0) {
    if (!this.alive) return;
    this.clearTimer();
    const status = this.ports.animation.status();
    if (status === 'forward' || status === 'completed') {
      if (delay > 0)
        this.timer = this.ports.timer(delay, () =>
          this.ports.animation.reverse(),
        );
      else this.ports.animation.reverse();
    }
  }
  globalPointer(pointer: number | string, down: boolean) {
    if (!this.alive || this.primaryPointer === pointer) return;
    if (
      (this.timer === null && this.ports.animation.status() === 'dismissed') ||
      !down
    )
      return;
    this.cancel();
  }
  cancel() {
    if (!this.alive || !this.options().enableTapToDismiss) return;
    this.dismiss();
    this.hover.clear();
  }
  tap() {
    if (!this.alive) return;
    if (
      this.ports.animation.status() === 'dismissed' &&
      this.options().enableFeedback
    )
      this.ports.feedback('tap');
    this.ports.triggered();
    this.show(0, this.hover.size ? undefined : this.options().touchDelay);
  }
  longPress() {
    if (!this.alive) return;
    if (
      this.ports.animation.status() === 'dismissed' &&
      this.options().enableFeedback
    )
      this.ports.feedback('longPress');
    this.ports.triggered();
    this.show(0);
  }
  pressUp() {
    if (this.alive && !this.hover.size) this.dismiss(this.options().touchDelay);
  }
  mouseEnter(device: number) {
    if (!this.alive) return;
    this.hover.add(device);
    const dismiss = this.registry.opened.filter(owner => !owner.hover.size);
    for (const owner of dismiss) owner.dismiss();
    this.show(dismiss.length ? 0 : this.options().hoverDelay);
  }
  mouseExit(device: number) {
    if (!this.alive || !this.hover.size) return;
    this.hover.delete(device);
    if (!this.hover.size) this.dismiss(this.options().dismissDelay);
  }
  ensureVisible() {
    if (!this.alive) return false;
    this.clearTimer();
    const status = this.ports.animation.status();
    if (status === 'forward' || status === 'completed') return false;
    this.show(0);
    return true;
  }
  dispose() {
    if (!this.alive) return;
    this.alive = false;
    this.clearTimer();
    this.registry.owners.delete(this);
    const at = this.registry.opened.indexOf(this);
    if (at >= 0) this.registry.opened.splice(at, 1);
    this.ports.animation.dispose();
    this.ports.drop();
  }
}
export const sourceTooltipRegistry = new SourceTooltipRegistry();
export function sourceTooltipTimer(
  delay: number,
  callback: () => void,
): SourceTooltipTimer {
  let active = true;
  const timer = setTimeout(() => {
    active = false;
    callback();
  }, delay);
  return {
    get isActive() {
      return active;
    },
    cancel() {
      active = false;
      clearTimeout(timer);
    },
  };
}
