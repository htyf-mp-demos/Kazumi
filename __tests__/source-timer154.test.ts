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
