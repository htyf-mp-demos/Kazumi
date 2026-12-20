type SourceCase = { id: string | number; [key: string]: any };
import { SourceVolumeGesture } from '@/services/source-volume-gesture';
const cases: SourceCase[] = require('../test-support/source-hud155/volume-cases.json'),
  reference = require('../test-support/source-hud155/volume-results.json');
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
test.each(cases)(
  'matches actual Source volume observable/native sequence: $id',
  async (c: any) => {
    let volume = c.initial;
    const writes: number[] = [],
      finished: number[] = [],
      snapshots: unknown[] = [];
    const model = new SourceVolumeGesture({
      getVolume: () => volume,
      setVolume: v => {
        volume = v;
      },
      sync: async v => {
        writes.push(v / 100);
      },
      finished: v => finished.push(v),
    });
    const snap = () => ({
      volume,
      writes: [...writes],
      finished: [...finished],
    });
    snapshots.push(snap());
    let time = 0;
    for (const step of c.steps) {
      switch (step.op) {
        case 'set':
          model.setDuringGesture(step.value);
          break;
        case 'tick':
          jest.advanceTimersByTime(step.time - time);
          time = step.time;
          break;
        case 'finish':
          await model.finish();
          break;
        case 'external':
          volume = Math.max(0, Math.min(100, step.value));
          model.externalChanged();
          break;
        case 'begin':
          model.begin();
          break;
      }
      await Promise.resolve();
      snapshots.push(snap());
    }
    expect(snapshots).toEqual(
      reference
        .find((r: any) => r.id === c.id)
        .snapshots.map((s: any) => ({
          volume: s.volume,
          writes: s.writes,
          finished: s.finished,
        })),
    );
    model.dispose();
  },
);
test('precise volume accumulates sub-unit deltas independently of its throttled display', () => {
  let volume = 50;
  const model = new SourceVolumeGesture({
    getVolume: () => volume,
    setVolume: v => {
      volume = v;
    },
    sync: async () => {},
  });
  model.begin();
  for (let i = 0; i < 8; i++) model.update(-3, 800);
  expect(volume).toBe(51);
  model.dispose();
});
test('disposal cancels pending writes and React lifetime replay can reactivate the adapter', async () => {
  let volume = 50;
  const sync = jest.fn(async () => {}),
    model = new SourceVolumeGesture({
      getVolume: () => volume,
      setVolume: v => {
        volume = v;
      },
      sync,
    });
  model.setDuringGesture(60);
  model.dispose();
  jest.advanceTimersByTime(80);
  expect(sync).not.toHaveBeenCalled();
  model.activate();
  model.setDuringGesture(70);
  await model.finish();
  expect(sync).toHaveBeenCalledWith(70);
  model.dispose();
});

test('a canceled adjustment cannot commit a stale fraction on the next release', async () => {
  let volume = 40;
  const sync = jest.fn(async (_value: number) => {});
  const model = new SourceVolumeGesture({
    getVolume: () => volume,
    setVolume: value => { volume = value; },
    sync,
  });
  model.begin();
  model.setDuringGesture(40.75);
  model.cancelPendingSync();
  volume = 65;
  model.externalChanged();
  model.begin();
  await model.finish();
  jest.advanceTimersByTime(100);
  expect(volume).toBe(65);
  expect(sync).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledWith(65);
});
