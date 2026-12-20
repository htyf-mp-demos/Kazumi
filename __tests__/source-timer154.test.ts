import { SourceTimedShutdownService } from '@/services/source-timed-shutdown';
import type { SourceDialogHandle } from '@/services/source-dialog-routes';
import cases from '../test-support/source-menu154/cases.json';
import reference from '../test-support/source-menu154/results.json';
test.each(cases.timer)(
  'executes original timer lifecycle case $id',
  async c => {
    jest.useFakeTimers({ now: 0 });
    const events: object[] = [],
      dialogs: { handle: SourceDialogHandle<void>; repeat: () => void }[] = [];
    let expired = 0,
      at = 0;
    const service = new SourceTimedShutdownService({
      showExpiry: (handle, repeat, onDismiss) => {
        let active = true;
        handle.attach({
          isActive: () => active,
          dismiss: () => {
            active = false;
            events.push({ event: 'dismiss' });
            onDismiss();
          },
        });
        dialogs.push({ handle, repeat });
        events.push({ event: 'show-expiry', mask: false });
      },
      toast: message => events.push({ event: 'toast', message }),
      error: message => events.push({ event: 'log', message }),
    });
    let previous = service.getSnapshot();
    const counts = [0, 0, 0];
    const unsubscribe = service.subscribe(() => {
      const next = service.getSnapshot();
      (['remaining', 'minutes', 'ticks'] as const).forEach((key, i) => {
        if (next[key] !== previous[key]) counts[i]++;
      });
      previous = next;
    });
    const callback = () => {
      expired++;
      events.push({ event: 'expired-callback' });
      if ('throwOnExpire' in c && c.throwOnExpire) throw Error('callback');
    };
    const expected = reference.timer.find(v => v.id === c.id)!;
    const snap = (i: number) => {
      const want = expected.snapshots[i];
      expect({
        ...service.getSnapshot(),
        formatted: service.formatRemainingTime(),
        expired,
        at,
        notifications: counts,
        expiryActive: dialogs.at(-1)?.handle.isActive ?? false,
      }).toEqual({
        active: want.active,
        remaining: want.remaining,
        minutes: want.minutes,
        ticks: want.ticks,
        formatted: want.formatted,
        expired: want.expired,
        at: want.at,
        notifications: want.notifications,
        expiryActive: want.expiryActive,
      });
      expect(service.formatMinutesToDisplay(want.last)).toBe(want.display);
    };
    snap(0);
    for (const [i, op] of c.ops.entries()) {
      if ('start' in op && op.start !== undefined)
        service.start(op.start, callback);
      if ('advance' in op && op.advance !== undefined) {
        at += op.advance;
        jest.advanceTimersByTime(op.advance);
      }
      if ('cancel' in op && op.cancel) service.cancel();
      if ('repeat' in op && op.repeat) dialogs.at(-1)!.repeat();
      if ('close' in op && op.close) dialogs.at(-1)!.handle.dismiss();
      if ('confirm' in op && op.confirm)
        service.confirmCustom(op.confirm[0], op.confirm[1], callback, () =>
          dialogs.at(-1)?.handle.dismiss(),
        );
      await Promise.resolve();
      snap(i + 1);
    }
    expect(events).toEqual(expected.events);
    unsubscribe();
    service.cancel();
    jest.useRealTimers();
  },
);

test('an expired dialog cannot restart or extend a replacement countdown', () => {
  jest.useFakeTimers();
  let repeat: () => void = () => { throw Error('Expected an expiry dialog'); };
  const toast = jest.fn();
  const service = new SourceTimedShutdownService({
    showExpiry: (handle, action, onDismiss) => {
      handle.attach({ isActive: () => true, dismiss: onDismiss });
      repeat = action;
    },
    toast,
    error: jest.fn(),
  });
  try {
    service.start(1);
    jest.advanceTimersByTime(60_000);
    service.start(15);
    jest.advanceTimersByTime(3000);
    repeat();
    expect(service.getSnapshot()).toMatchObject({ minutes: 15, remaining: 897 });
    expect(toast).not.toHaveBeenCalled();
  } finally {
    service.cancel();
    jest.useRealTimers();
  }
});

test.each(['cancel', 'replace'])('an obsolete tick after %s cannot affect the player', action => {
  jest.useFakeTimers();
  const intervals = jest.spyOn(globalThis, 'setInterval');
  const showExpiry = jest.fn();
  const pause = jest.fn();
  const service = new SourceTimedShutdownService({ showExpiry, toast: jest.fn(), error: jest.fn() });
  try {
    service.start(1, pause);
    const oldTick = intervals.mock.calls.at(-1)![0] as () => void;
    jest.advanceTimersByTime(59_000);
    if (action === 'cancel') service.cancel();
    else service.start(15, pause);
    const snapshot = service.getSnapshot();
    oldTick();
    expect(service.getSnapshot()).toEqual(snapshot);
    expect(showExpiry).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
    if (action === 'replace') {
      jest.advanceTimersByTime(1000);
      expect(service.getSnapshot().remaining).toBe(899);
    }
  } finally {
    service.cancel();
    intervals.mockRestore();
    jest.useRealTimers();
  }
});

test.each(['expiry callback', 'tick subscriber'])('a restart from the %s retires the previous expiry dialog', source => {
  jest.useFakeTimers();
  const showExpiry = jest.fn();
  const pauseNext = jest.fn();
  const service = new SourceTimedShutdownService({ showExpiry, error: jest.fn(), toast: jest.fn() });
  let restarted = false;
  const restart = () => {
    if (restarted) return;
    restarted = true;
    service.start(15, pauseNext);
  };
  const unsubscribe = service.subscribe(() => {
    if (source === 'tick subscriber' && service.getSnapshot().ticks === 1) restart();
  });
  try {
    service.start(1, source === 'expiry callback' ? restart : undefined);
    jest.advanceTimersByTime(60_000);
    expect(service.getSnapshot()).toMatchObject({ active: true, minutes: 15, remaining: 900 });
    expect(pauseNext).not.toHaveBeenCalled();
    expect(showExpiry).not.toHaveBeenCalled();
  } finally {
    unsubscribe();
    service.cancel();
    jest.useRealTimers();
  }
});
