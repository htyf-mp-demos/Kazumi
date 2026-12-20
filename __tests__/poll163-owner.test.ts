import {
  SourcePlayerPeriodic,
  type SourcePlayerTickState,
} from '@/services/source-player-periodic';
const state: SourcePlayerTickState = {
  desktop: false,
  volumeSeeking: false,
  brightnessSeeking: false,
  playing: true,
  loading: false,
  hasHistory: true,
  canRecord: true,
  positionMs: 2200,
  durationMs: 8000,
  completed: false,
  nearEnd: false,
  hasNext: true,
  autoPlayNext: true,
};
function fixture(
  overrides: Partial<
    ConstructorParameters<typeof SourcePlayerPeriodic>[0]
  > = {},
) {
  const ports = {
    isCurrent: () => true,
    syncPlaybackState: jest.fn(),
    emitDanmaku: jest.fn(),
    read: () => state,
    readBrightness: jest.fn(async () => 0.4),
    applyBrightness: jest.fn(),
    updateHistory: jest.fn(),
    restartFromBeginning: jest.fn(),
    nextTitle: () => undefined,
    toast: jest.fn(),
    onCancelForNext: jest.fn(),
    changeEpisode: jest.fn(),
    ...overrides,
  };
  return { ports, timer: new SourcePlayerPeriodic(ports) };
}
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
test('a superseded native brightness sample is never applied to the HUD', async () => {
  const { ports, timer } = fixture({ readBrightness: async () => undefined });
  timer.restart();
  await jest.advanceTimersByTimeAsync(1000);
  expect(ports.applyBrightness).not.toHaveBeenCalled();
  expect(ports.updateHistory).toHaveBeenCalledTimes(1);
  timer.dispose();
});
test('pause preserves the already-issued brightness Future, and restart begins a full one-second deadline', async () => {
  let resolve!: (value: number) => void;
  const { ports, timer } = fixture({
    readBrightness: () =>
      new Promise(done => {
        resolve = done;
      }),
  });
  timer.restart();
  jest.advanceTimersByTime(1000);
  timer.pause();
  resolve(0.7);
  await Promise.resolve();
  expect(ports.applyBrightness).toHaveBeenLastCalledWith(0.7);
  jest.advanceTimersByTime(4000);
  expect(ports.updateHistory).toHaveBeenCalledTimes(1);
  timer.restart();
  jest.advanceTimersByTime(999);
  expect(ports.updateHistory).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1);
  expect(ports.updateHistory).toHaveBeenCalledTimes(2);
  timer.dispose();
});
test('read history and completion after preceding synchronous ports, preserving Source getter ordering', () => {
  let loading = false;
  const { ports, timer } = fixture({
    emitDanmaku: () => {
      loading = true;
    },
    read: () => ({ ...state, loading, completed: true }),
  });
  timer.restart();
  jest.advanceTimersByTime(1000);
  expect(ports.updateHistory).not.toHaveBeenCalled();
  expect(ports.changeEpisode).not.toHaveBeenCalled();
  expect(timer.running).toBe(true);
  timer.dispose();
});
test('disposed ownership cannot be restarted and pending brightness cannot write to a replacement item', async () => {
  let resolve!: (value: number) => void;
  const { ports, timer } = fixture({
    readBrightness: () =>
      new Promise(done => {
        resolve = done;
      }),
  });
  timer.restart();
  jest.advanceTimersByTime(1000);
  timer.dispose();
  timer.restart();
  resolve(0.9);
  await Promise.resolve();
  jest.advanceTimersByTime(5000);
  expect(ports.applyBrightness).not.toHaveBeenCalled();
  expect(ports.updateHistory).toHaveBeenCalledTimes(1);
  expect(timer.running).toBe(false);
});
