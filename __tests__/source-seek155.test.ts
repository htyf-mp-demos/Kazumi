type SourceCase = { id: string | number; [key: string]: any };
import {
  SourcePlayerSeekController,
  type SourceSeekPlayer,
} from '@/services/source-player-seek';
import { PlayerSeekBridge } from '@/services/player-seek-bridge';
const cases: SourceCase[] =
  require('../test-support/source-hud155/cases.json').seek;
const reference = require('../test-support/source-hud155/results.json').seek;
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(r => {
    resolve = r;
  });
  return { promise, resolve };
};
const drain = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
test.each(cases)(
  'matches actual complete Source async seek trace: $id',
  async (c: any) => {
    const events: string[] = [],
      results: unknown[] = [],
      pendingSeek: ReturnType<typeof deferred>[] = [],
      pendingPause: ReturnType<typeof deferred>[] = [];
    const createPlayer = (id: number): SourceSeekPlayer => ({
      seek: async (ms: number) => {
        events.push(`seek:${id}:${ms}`);
        if (c.failSeek) throw new Error('seek');
        if (c.deferSeek) {
          const d = deferred();
          pendingSeek.push(d);
          await d.promise;
        }
      },
    });
    const p = {
      mediaPlayer: c.player === false ? null : createPlayer(1),
      currentPosition: 3000,
      duration: c.duration ?? 10000,
      playerPlaying: c.playing ?? true,
      isCurrentPlayer(player: SourceSeekPlayer) {
        return this.mediaPlayer === player;
      },
    };
    const controller = new SourcePlayerSeekController({
      playback: p,
      clearDanmaku: () => {
        events.push('clear');
      },
      pause: async sync => {
        events.push(`pause:${sync}`);
        p.playerPlaying = false;
        if (c.deferPause) {
          const d = deferred();
          pendingPause.push(d);
          await d.promise;
        }
      },
      play: async sync => {
        events.push(`play:${sync}`);
        p.playerPlaying = true;
      },
      onSeekCompleted: async sync => {
        events.push(`complete:${sync}`);
        if (c.failCompletion) throw new Error('completion');
      },
      warn: () => events.push('warn'),
    });
    const snapshots: unknown[] = [];
    const snap = () => ({
      position: p.currentPosition,
      playing: p.playerPlaying,
      active: controller.hasActiveInteractiveSeek,
      events: [...events],
      results: [...results],
    });
    snapshots.push(snap());
    let previous: Promise<boolean> | undefined;
    for (const [i, step] of c.steps.entries()) {
      switch (step.op) {
        case 'seek':
          void controller.seekTo(step.value).then(() => {
            results.push({ step: i, kind: 'seek' });
          });
          break;
        case 'begin':
          controller.beginInteractiveSeek();
          break;
        case 'update':
          results.push({
            step: i,
            kind: 'update',
            value: controller.updateInteractiveSeek(step.value),
          });
          break;
        case 'finish': {
          const f = controller.finishInteractiveSeek(step.cancel ?? false),
            same = f === previous;
          previous = f;
          void f.then(v => {
            results.push({
              step: i,
              kind: 'finish',
              value: v,
              samePrevious: same,
            });
          });
          break;
        }
        case 'invalidate':
          controller.invalidateInteractiveSeek();
          break;
        case 'replace':
          p.mediaPlayer = createPlayer(2);
          break;
        case 'resolvePause':
          pendingPause.shift()?.resolve();
          break;
        case 'resolveSeek':
          pendingSeek.shift()?.resolve();
          break;
      }
      await drain();
      snapshots.push(snap());
    }
    expect(snapshots).toEqual(
      reference.find((r: any) => r.id === c.id).snapshots,
    );
  },
);
test('native bridge waits for an exact float32 target acknowledgement, not a progress-like event', async () => {
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(submit);
  let done = false;
  const promise = bridge.seek(12345).then(() => {
    done = true;
  });
  expect(submit).toHaveBeenCalledWith(12.345);
  expect(bridge.acknowledge(12)).toBe(false);
  await drain();
  expect(done).toBe(false);
  expect(bridge.acknowledge(Math.fround(12.345))).toBe(true);
  await promise;
  expect(done).toBe(true);
});
test('native errors and disposal release the pending native await without accepting later events', async () => {
  const bridge = new PlayerSeekBridge(() => {});
  const promise = bridge.seek(4000);
  bridge.fail(new Error('decoder failed'));
  await expect(promise).rejects.toThrow('decoder failed');
  const second = bridge.seek(6000);
  bridge.dispose();
  await expect(second).rejects.toThrow('Playback disposed');
  expect(bridge.acknowledge(6)).toBe(false);
  await expect(bridge.seek(8000)).rejects.toThrow('Playback disposed');
});

test('native bridge rejects overlapping submissions without abandoning the first await', async () => {
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(submit),
    first = bridge.seek(3000);
  await expect(bridge.seek(4000)).rejects.toThrow('already pending');
  expect(submit).toHaveBeenCalledTimes(1);
  bridge.acknowledge(3);
  await first;
  bridge.dispose();
});
test('React lifetime replay reactivates a disposed native bridge', async () => {
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(submit);
  bridge.dispose();
  bridge.activate();
  const done = bridge.seek(3000);
  bridge.acknowledge(3);
  await done;
  expect(submit).toHaveBeenCalledWith(3);
  bridge.dispose();
});

test('scheduler restart resets the1s emission phase and preserves independently scheduled entries', async () => {
  jest.useFakeTimers();
  const {
    SourceDanmakuScheduler,
  } = require('@/utils/source-danmaku-scheduler');
  const emitted = jest.fn();
  const entry = { time: 1, type: 1, color: '#ffffff', text: 'original' };
  const scheduler = new SourceDanmakuScheduler(
    () => ({
      positionMicroseconds: 1000000n,
      offsetSeconds: 0,
      playing: true,
      buffering: false,
      enabled: true,
      current: true,
      generation: 0,
      entriesAt: () => [entry],
      sourceEnabled: () => true,
      colorEnabled: true,
      blocked: () => false,
    }),
    emitted,
  );
  jest.advanceTimersByTime(500);
  scheduler.pausePeriodic();
  jest.advanceTimersByTime(200);
  scheduler.restartPeriodic();
  jest.advanceTimersByTime(300);
  expect(emitted).not.toHaveBeenCalled();
  jest.advanceTimersByTime(700);
  jest.advanceTimersByTime(1);
  expect(emitted).toHaveBeenCalledTimes(1);
  scheduler.dispose();
  jest.useRealTimers();
});

const restartCases: {
  id: string;
  steps: any[];
}[] = require('../test-support/source-hud155/restart-cases.json');
const restartReference = require('../test-support/source-hud155/restart-results.json');
test.each(restartCases)(
  'matches actual Source restart method/periodic phase: $id',
  c => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const {
      SourceDanmakuScheduler,
    } = require('@/utils/source-danmaku-scheduler');
    let scheduler: InstanceType<typeof SourceDanmakuScheduler>;
    const ticks: number[] = [],
      snapshots: unknown[] = [[]];
    let time = 0;
    const create = () =>
      new SourceDanmakuScheduler(
        () => ({
          positionMicroseconds: 1000000n,
          offsetSeconds: 0,
          playing: true,
          buffering: false,
          enabled: true,
          current: true,
          generation: 0,
          entriesAt: () => {
            ticks.push(Date.now());
            return [];
          },
          sourceEnabled: () => true,
          colorEnabled: true,
          blocked: () => false,
        }),
        () => {},
      );
    for (const step of c.steps) {
      switch (step.op) {
        case 'start':
          scheduler = create();
          break;
        case 'stop':
          scheduler!.pausePeriodic();
          break;
        case 'restart':
          scheduler!.restartPeriodic();
          break;
        case 'tick':
          jest.advanceTimersByTime(step.time - time);
          time = step.time;
          break;
      }
      snapshots.push([...ticks]);
    }
    expect(snapshots).toEqual(
      restartReference.find((r: any) => r.id === c.id).snapshots,
    );
    scheduler!.dispose();
    jest.useRealTimers();
  },
);

test('iOS native-position equality resolves a no-op without waiting for an event that is never emitted', async () => {
  const submit = jest.fn(),
    read = jest.fn(async () => Math.fround(12.345)),
    bridge = new PlayerSeekBridge(submit, read);
  await bridge.seek(12345);
  expect(read).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
});
test('a native position query does not turn an approximate progress value into a seek acknowledgement', async () => {
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(submit, async () => 12.344);
  let done = false;
  const pending = bridge.seek(12345).then(() => {
    done = true;
  });
  await drain();
  expect(submit).toHaveBeenCalledWith(12.345);
  expect(done).toBe(false);
  bridge.acknowledge(12.345);
  await pending;
});
test('replacement while reading native position cannot submit an old seek', async () => {
  let resolve!: (value: number) => void;
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(
      submit,
      () =>
        new Promise(r => {
          resolve = r;
        }),
    );
  const pending = bridge.seek(3000);
  bridge.dispose();
  resolve(0);
  await expect(pending).rejects.toThrow('Playback disposed');
  await drain();
  expect(submit).not.toHaveBeenCalled();
});

test('a synchronously unavailable native-position query falls back to the owned seek command', async () => {
  const submit = jest.fn(),
    bridge = new PlayerSeekBridge(submit, () => {
      throw new Error('position unavailable');
    });
  const pending = bridge.seek(3000);
  expect(submit).toHaveBeenCalledWith(3);
  bridge.acknowledge(3);
  await pending;
});

const nativeConversionCases: {
  requestedSeconds: number;
  publicPosition: number;
}[] = require('../test-support/source-hud155/native-seek/results.json');
test.each(nativeConversionCases)(
  'matches actual iOS CoreMedia no-op conversion for $requestedSeconds seconds',
  async (c: { requestedSeconds: number; publicPosition: number }) => {
    const submit = jest.fn(),
      bridge = new PlayerSeekBridge(submit, async () => c.publicPosition);
    let done = false;
    const promise = bridge.seek(c.requestedSeconds * 1000).then(() => {
      done = true;
    });
    await drain();
    // RCTPlayerOperations sees this exact CMTime equality and emits no callback.
    // Resolve only from the native read; issuing a command would wait forever.
    expect(submit).not.toHaveBeenCalled();
    expect(done).toBe(true);
    await promise;
  },
);

test('a rejected async RN seek command fails the owned await, while fulfilled command submission is not completion', async () => {
  const error = new Error('seek command unavailable');
  const bridge = new PlayerSeekBridge(async () => {
    throw error;
  });
  const failed = jest.fn();
  const pending = bridge.seek(3000).catch(failed);
  await drain();
  expect(failed).toHaveBeenCalledWith(error);
  await pending;
  const second = new PlayerSeekBridge(async () => {});
  let completed = false;
  const awaited = second.seek(4000).then(() => {
    completed = true;
  });
  await drain();
  expect(completed).toBe(false);
  second.acknowledge(4);
  await awaited;
});
