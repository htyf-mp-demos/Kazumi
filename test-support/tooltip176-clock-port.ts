// Explicit deterministic Timer/linear Animation port shared by the JS harness.
// Mirrors the DECLARED Dart port, not a native AnimationController or clock.
import {
  SourceTooltipController,
  SourceTooltipRegistry,
  type SourceTooltipStatus,
  type SourceTooltipTimer,
} from '../src/services/source-tooltip';
export function runTooltip176Case(c: any) {
  let now = 0;
  const events: unknown[][] = [],
    timers: { due: number; active: boolean; callback: () => void }[] = [];
  const registry = new SourceTooltipRegistry();
  const states = new Map<
    string,
    {
      owner: SourceTooltipController;
      visible: boolean;
      status: SourceTooltipStatus;
      value: number;
      from: number;
      to: number;
      anchor: number;
      duration: number;
      running: boolean;
    }
  >();
  const timer = (delay: number, callback: () => void): SourceTooltipTimer => {
    const t = { due: now + delay, active: true, callback };
    timers.push(t);
    return {
      get isActive() {
        return t.active;
      },
      cancel() {
        t.active = false;
      },
    };
  };
  for (const [id, options] of Object.entries(c.owners) as [string, any][]) {
    const s = {
      owner: null as unknown as SourceTooltipController,
      visible: false,
      status: 'dismissed' as SourceTooltipStatus,
      value: 0,
      from: 0,
      to: 0,
      anchor: 0,
      duration: 0,
      running: false,
    };
    const animate = (to: number) => {
      s.from = s.value;
      s.to = to;
      s.anchor = now;
      s.duration = (to === 1 ? 150 : 75) * Math.abs(to - s.value);
      s.running = s.duration > 0;
      s.status = s.running
        ? to === 1
          ? 'forward'
          : 'reverse'
        : to === 1
          ? 'completed'
          : 'dismissed';
      if (!s.running) s.value = to;
      s.owner.statusChanged(s.status);
    };
    s.owner = new SourceTooltipController(
      registry,
      () => ({
        message: options.message ?? id,
        hoverDelay: options.hoverDelay ?? 0,
        touchDelay: options.touchDelay ?? 1500,
        dismissDelay: options.dismissDelay ?? 100,
        enableTapToDismiss: options.dismiss ?? true,
        enableFeedback: options.feedback ?? true,
      }),
      {
        timer,
        animation: {
          status: () => s.status,
          forward: () => animate(1),
          reverse: () => animate(0),
          dispose: () => {
            s.running = false;
          },
        },
        overlay: visible => {
          s.visible = visible;
          events.push([visible ? 'show' : 'hide', id]);
        },
        drop: () => {
          s.visible = false;
        },
        announce: message => events.push(['announce', id, message]),
        feedback: kind => events.push(['feedback', id, kind]),
        triggered: () => events.push(['trigger', id]),
      },
    );
    states.set(id, s);
  }
  const elapse = (at: number) => {
    for (;;) {
      const due = timers
        .filter(t => t.active && t.due <= at)
        .sort((a, b) => a.due - b.due)[0];
      if (!due) break;
      now = due.due;
      due.active = false;
      due.callback();
    }
    now = at;
  };
  const snapshots = [];
  for (const step of c.steps) {
    const s = states.get(step.owner),
      p = s?.owner;
    switch (step.op) {
      case 'long':
        p!.longPress();
        break;
      case 'tap':
        p!.tap();
        break;
      case 'up':
        p!.pressUp();
        break;
      case 'enter':
        p!.mouseEnter(step.device ?? 0);
        break;
      case 'exit':
        p!.mouseExit(step.device ?? 0);
        break;
      case 'cancel':
        p!.cancel();
        break;
      case 'primary':
        p!.primaryPointer = step.pointer;
        break;
      case 'global':
        registry.pointerEvent(step.pointer ?? 1, step.down ?? true);
        break;
      case 'ensure':
        events.push(['ensure', step.owner, p!.ensureVisible()]);
        break;
      case 'dismissAll':
        events.push(['dismissAll', registry.dismissAll()]);
        break;
      case 'time':
        elapse(step.at);
        break;
      case 'frame':
        elapse(step.at);
        for (const a of states.values()) {
          if (!a.running) continue;
          const t = Math.max(0, Math.min(1, (now - a.anchor) / a.duration));
          a.value = a.from + (a.to - a.from) * t;
          if (now - a.anchor > a.duration) {
            a.running = false;
            a.status = a.to === 1 ? 'completed' : 'dismissed';
            a.owner.statusChanged(a.status);
          }
        }
        break;
      case 'dispose':
        p!.dispose();
        break;
    }
    snapshots.push({
      owners: Object.fromEntries(
        [...states].map(([id, s]) => [
          id,
          {
            mounted: s.owner.mounted,
            visible: s.visible,
            status: s.status,
            timerActive: s.owner.timerActive,
            hover: [...s.owner.hover].sort((a, b) => a - b),
          },
        ]),
      ),
      opened: registry.opened.map(
        p => [...states].find(([, s]) => s.owner === p)![0],
      ),
      events: events.map(e => [...e]),
    });
  }
  return { id: c.id, snapshots };
}
