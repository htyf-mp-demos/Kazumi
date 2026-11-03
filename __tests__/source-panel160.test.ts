import {
  filterSourceSkipDigits,
  parseSourceSkipSeconds,
  sourceSkipTargetSeconds,
} from '@/utils/source-player-panel';
test('player skip input accepts zero/empty differently from global settings and preserves int64 identity', () => {
  expect(parseSourceSkipSeconds('')).toBeNull();
  expect(parseSourceSkipSeconds('0')).toBe(0);
  expect(parseSourceSkipSeconds('00080')).toBe(80);
  expect(parseSourceSkipSeconds('9007199254740993')).toBe('9007199254740993');
  expect(parseSourceSkipSeconds('9223372036854775807')).toBe(
    '9223372036854775807',
  );
  expect(() => parseSourceSkipSeconds('9223372036854775808')).toThrow();
});
test('digits-only matches Source ASCII input and huge skip Duration follows int64 wrap rather than a JS number approximation', () => {
  expect(filterSourceSkipDigits('１２3-4.5e6')).toBe('3456');
  expect(sourceSkipTargetSeconds(3, 80)).toBe(83);
  // Dart Duration(seconds: int64.max) wraps to -1000000 microseconds.
  expect(sourceSkipTargetSeconds(3, '9223372036854775807')).toBe(2);
});

const skipCases: {
  id: string;
  raw: string;
  initial: number;
  currentMs: number;
  durationMs: number;
}[] = require('../test-support/source-panel160/skip-cases.json');
const skipResults: {
  id: string;
  input: string;
  error: string | null;
  currentSeconds: string;
  storedSeconds: string;
  targetMs: string;
  events: string[];
}[] = require('../test-support/source-panel160/skip-results.json');
test.each(skipCases)(
  'matches actual original dialog and complete seek controller: $id',
  async c => {
    const {
      SourcePlayerSeekController,
    } = require('@/services/source-player-seek');
    const expected = skipResults.find(r => r.id === c.id)!;
    const events: string[] = [];
    const input = filterSourceSkipDigits(c.raw);
    let value: number | string = c.initial,
      error = false;
    try {
      const parsed = parseSourceSkipSeconds(input);
      if (parsed !== null) {
        value = parsed;
        events.push(`put:${parsed}`);
      }
      events.push('dismiss');
    } catch {
      error = true;
    }
    const player = {
      seek: async (ms: number) => {
        events.push(`seek:${ms}`);
      },
    };
    const playback = {
      mediaPlayer: player,
      currentPosition: c.currentMs,
      duration: c.durationMs,
      playerPlaying: true,
      isCurrentPlayer: (p: unknown) => p === player,
    };
    const seek = new SourcePlayerSeekController({
      playback,
      clearDanmaku: () => events.push('clear'),
      pause: async () => {},
      play: async () => {},
      onSeekCompleted: async () => {},
      warn: () => events.push('warn'),
    });
    await seek.seekTo(
      sourceSkipTargetSeconds(c.currentMs / 1000, value) * 1000,
    );
    expect(input).toBe(expected.input);
    expect(error).toBe(expected.error !== null);
    expect(String(value)).toBe(expected.currentSeconds);
    expect(String(playback.currentPosition)).toBe(expected.targetMs);
    expect(events).toEqual(expected.events);
  },
);
