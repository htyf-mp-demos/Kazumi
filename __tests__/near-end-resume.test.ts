import {
  sourceSavedProgressMs,
  sourceResumedNearEnd,
  sourceResumeMs,
} from '@/services/playback-policy';
it('matches Source HistoryRepository five-second boundary and preserves unknown duration', () => {
  expect(sourceSavedProgressMs(14999, 20000)).toBe(14999);
  expect(sourceSavedProgressMs(15000, 20000)).toBe(0);
  expect(sourceSavedProgressMs(20000, 20000)).toBe(0);
  expect(sourceSavedProgressMs(20000, 0)).toBe(20000);
  expect(sourceResumeMs(sourceSavedProgressMs(14999, 20000))).toBe(14000);
});
it('replays a stale near-end starting offset without marking it as a normal completed episode', () => {
  expect(sourceResumedNearEnd(8000, 8000)).toBe(true);
  expect(sourceResumedNearEnd(15000, 20000)).toBe(true);
  expect(sourceResumedNearEnd(14000, 20000)).toBe(false);
  expect(sourceResumedNearEnd(0, 8000)).toBe(false);
  expect(sourceResumedNearEnd(8000, 0)).toBe(false);
});
