import {
  SourcePlayerPeriodic,
  type SourcePlayerTickState,
} from '@/services/source-player-periodic';
type Case = SourcePlayerTickState & {
  id: string;
  brightness: number;
  disposeBeforeBrightness?: boolean;
  episode: number;
  roadLength: number;
  nextTitle: string | null;
  history: boolean;
  canRecord: boolean;
  position: number;
  duration: number;
  autoNext: boolean;
  volumeSeeking: boolean;
  brightnessSeeking: boolean;
  desktop: boolean;
  nearEnd: boolean;
};
const cases: Case[] = require('../test-support/source-poll163/cases.json');
const results: {
  id: string;
  events: unknown[];
  cancelled: boolean;
}[] = require('../test-support/source-poll163/results.json');
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
test.each(cases)('complete original ordered tick: $id', async c => {
  const events: unknown[] = [];
  let alive = true,
    resolve!: (value: number) => void;
  const timer = new SourcePlayerPeriodic({
    isCurrent: () => alive,
    syncPlaybackState: () => events.push('sync'),
    updateAndroidPIPActions: () => events.push('pip'),
    syncAudioServiceState: () => events.push('audio'),
    emitDanmaku: () => events.push('danmaku'),
    read: () => ({
      ...c,
      hasHistory: c.history,
      canRecord: c.canRecord,
      hasNext: c.episode < c.roadLength,
      autoPlayNext: c.autoNext,
      positionMs: c.position,
      durationMs: c.duration,
      nearEnd: c.nearEnd,
    }),
    applyExternalVolume: () => events.push(['volume', 45]),
    readBrightness: () => {
      events.push('read-brightness');
      return new Promise(done => {
        resolve = done;
      });
    },
    applyBrightness: v => events.push(['brightness', v]),
    updateHistory: (p, d) => events.push(['history', p, d]),
    restartFromBeginning: () => events.push('restart'),
    nextTitle: () => c.nextTitle ?? undefined,
    toast: text => events.push(['toast', text]),
    changeEpisode: () => events.push(['change', c.episode + 1, 0]),
    setSyncPlayCurrentPosition: () => events.push('syncplay'),
    onCancelForNext: () => events.push('cancel'),
  });
  timer.restart();
  jest.advanceTimersByTime(1000);
  if (c.disposeBeforeBrightness) alive = false;
  resolve?.(c.brightness);
  await Promise.resolve();
  expect({ id: c.id, events, cancelled: !timer.running }).toEqual(
    results.find(v => v.id === c.id),
  );
  timer.dispose();
});
