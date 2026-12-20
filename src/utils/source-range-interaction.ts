// Copyright 2014 The Flutter Authors. All rights reserved.
// Source _RenderRangeSlider interaction ordering, BSD-3-Clause.
// docs/licenses/flutter.txt; evidence/search101-range-interaction.json.
import { sourceRangeStep, sourceRangeThumb } from './source-range-slider';

export type RangeThumb = 0 | 1;
type Values = readonly [number, number];
/** Linear AnimationController command, in milliseconds before its paint curve. */
export type RangeMotionCommand = { from: number; to: number; duration: number };
type MotionName = 'overlay' | 'indicator';
type TimerHandle = ReturnType<typeof setTimeout>;
type Host = {
  values: () => {
    start: number;
    end: number;
    width: number;
    divisions: number;
  };
  changed: (values: Values) => void;
  started?: (values: Values) => void;
  ended?: (values: Values) => void;
  focus?: (thumb: RangeThumb) => void;
  activity?: (active: boolean, last: RangeThumb | null) => void;
  motion: (name: MotionName, command: RangeMotionCommand) => void;
  /** Flutter AnimationBehavior.normal scales controller time to5% on reduce motion. */
  reduced: () => boolean;
  now?: () => number;
  schedule?: (callback: () => void, delay: number) => TimerHandle;
  cancel?: (handle: TimerHandle) => void;
};

/** A sampled, linear0..1 AnimationController; paint easing is applied separately.
 * Retargets travel only the remaining fraction, rounded to Dart microseconds. */
class RangeMotion {
  private from = 0;
  private to = 0;
  private began = 0;
  private duration = 0;
  value(now: number) {
    const t =
      this.duration === 0
        ? 1
        : Math.min(1, Math.max(0, (now - this.began) / this.duration));
    return this.from + (this.to - this.from) * t;
  }
  completed(now: number) {
    return this.to === 1 && now >= this.began + this.duration;
  }
  animate(to: number, now: number, reduced: boolean): RangeMotionCommand {
    this.from = this.value(now);
    this.to = to;
    this.began = now;
    this.duration =
      (Math.round(100_000 * Math.abs(to - this.from)) / 1000) *
      (reduced ? 0.05 : 1);
    return { from: this.from, to, duration: this.duration };
  }
}

/** Source discrete LTR slider interaction, independent of native recognizers.
 * Inputs/outputs are normalized values; width is the full control in logical
 * points. Caller retains current controlled values and maps callbacks to its
 * widget. The500ms label timer is separate from the immediate overlay reversal.
 * Dispose cancels timers. This does not implement a platform gesture arena. */
export class SourceRangeInteraction {
  private active = false;
  private last: RangeThumb | null = null;
  private next: Values | null = null;
  private timer: TimerHandle | null = null;
  private deadline: number | null = null;
  private disposed = false;
  private overlay = new RangeMotion();
  private indicator = new RangeMotion();
  constructor(private host: Host) {}
  private now = () => this.host.now?.() ?? performance.now();
  private schedule = (callback: () => void, delay: number) =>
    this.host.schedule?.(callback, delay) ?? setTimeout(callback, delay);
  private cancel = (handle: TimerHandle) =>
    this.host.cancel ? this.host.cancel(handle) : clearTimeout(handle);
  private animate(name: MotionName, target: number) {
    this.host.motion(
      name,
      this[name].animate(target, this.now(), this.host.reduced()),
    );
  }
  private discrete(values: Values): Values {
    const { divisions } = this.host.values();
    return [
      sourceRangeStep(values[0], divisions),
      sourceRangeStep(values[1], divisions),
    ];
  }
  private notify() {
    this.host.activity?.(this.active, this.last);
  }

  /** Source _startInteraction: initial thumb selection always receives dx=0. */
  start(value: number) {
    if (this.disposed || this.active) return;
    const state = this.host.values(),
      tap = Math.max(0, Math.min(1, value));
    this.last = sourceRangeThumb(state.start, state.end, tap, state.width, 0);
    if (this.last === null) {
      this.notify();
      return;
    }
    this.host.focus?.(this.last);
    this.active = true;
    const current = this.discrete([state.start, state.end]);
    this.next = this.last === 0 ? [tap, current[1]] : [current[0], tap];
    this.host.started?.(current);
    this.host.changed(this.discrete(this.next));
    this.animate('overlay', 1);
    this.animate('indicator', 1);
    if (this.timer !== null) this.cancel(this.timer);
    this.deadline = this.now() + 500;
    this.timer = this.schedule(() => {
      this.timer = null;
      this.deadline = null;
      if (
        !this.disposed &&
        !this.active &&
        this.indicator.completed(this.now())
      )
        this.animate('indicator', 0);
    }, 500);
    this.notify();
  }

  /** Source _handleDragUpdate: a first directional selection has no new timer. */
  update(value: number, dx: number) {
    if (this.disposed) return;
    const state = this.host.values();
    let started = false;
    if (this.last === null) {
      this.last = sourceRangeThumb(
        state.start,
        state.end,
        value,
        state.width,
        dx,
      );
      if (this.last !== null) {
        started = true;
        this.active = true;
        this.animate('overlay', 1);
        this.animate('indicator', 1);
      }
    }
    if (this.last !== null) {
      const current = this.discrete([state.start, state.end]);
      if (started) this.host.started?.(current);
      const drag = sourceRangeStep(value, state.divisions);
      this.next =
        this.last === 0
          ? [Math.min(drag, current[1]), current[1]]
          : [current[0], Math.max(drag, current[0])];
      this.host.changed(this.discrete(this.next));
    }
    this.notify();
  }

  /** Source _endInteraction retains last thumb for overlay/shadow/paint order. */
  end() {
    if (this.disposed) return;
    if (this.timer === null) this.animate('indicator', 0);
    if (this.active && this.last !== null && this.next !== null) {
      this.host.ended?.(this.discrete(this.next));
      this.active = false;
    }
    this.animate('overlay', 0);
    this.notify();
  }
  /** Diagnostic snapshot for actual Source state/linear-controller references. */
  snapshot() {
    return {
      active: this.active,
      last: this.last,
      next: this.next,
      deadline: this.deadline,
      overlay: this.overlay.value(this.now()),
      indicator: this.indicator.value(this.now()),
    };
  }
  dispose() {
    this.disposed = true;
    if (this.timer !== null) this.cancel(this.timer);
    this.timer = null;
    this.deadline = null;
  }
}

/** Map RNGH callback ownership to Source TapDown/drag callbacks.100ms begins
 * from pointer down; a winning quick tap starts at its original down point.
 * A losing recognizer must not finish the winning interaction twice. Actual
 * native recognition/scroll arbitration still needs device comparison. */
export class SourceRangeGesture {
  private owner: 'none' | 'possible' | 'pan' = 'none';
  private downX = 0;
  private lastX = 0;
  private timer: TimerHandle | null = null;
  constructor(
    private interaction: SourceRangeInteraction,
    private width: () => number,
  ) {}
  private value(x: number) {
    return (x - 24) / (this.width() - 48);
  }
  private hasTrack() {
    const width = this.width();
    return Number.isFinite(width) && width > 48;
  }
  layoutChanged() {
    if (this.hasTrack() || this.owner === 'none') return;
    this.clear();
    this.owner = 'none';
    this.interaction.end();
  }
  private clear() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
  down(x: number) {
    if (this.owner !== 'none' || !this.hasTrack()) return;
    this.owner = 'possible';
    this.downX = this.lastX = x;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.owner === 'possible' && this.hasTrack())
        this.interaction.start(this.value(this.downX));
    }, 100);
  }
  panStart(x: number) {
    if (!this.hasTrack()) return;
    this.clear();
    this.owner = 'pan';
    this.lastX = x;
    this.interaction.start(this.value(x));
  }
  panUpdate(x: number, delta?: number) {
    if (this.owner !== 'pan' || !this.hasTrack()) return;
    const dx = delta ?? x - this.lastX;
    this.lastX = x;
    this.interaction.update(this.value(x), dx);
  }
  panEnd() {
    if (this.owner !== 'pan') return;
    this.clear();
    this.owner = 'none';
    this.interaction.end();
  }
  tapEnd(success: boolean) {
    if (this.owner !== 'possible') return;
    this.clear();
    if (success && this.hasTrack()) this.interaction.start(this.value(this.downX));
    this.owner = 'none';
    this.interaction.end();
  }
  dispose() {
    this.clear();
    this.owner = 'none';
  }
}
