import { historyDismissRelease } from '@/utils/history-dismiss';
it('uses the strict .4 threshold and remaining fraction of the 200ms movement duration', () => {
  expect(historyDismissRelease(0.4, 0, 0)).toEqual({ target: 0, duration: 80 });
  expect(historyDismissRelease(0.5, 0, 0)).toEqual({
    target: 1,
    duration: 100,
  });
  expect(historyDismissRelease(1, 0, 0)).toEqual({ target: 1, duration: 0 });
});
it('recognizes only sufficiently fast horizontal flings and preserves reverse-fling intent', () => {
  expect(historyDismissRelease(0.2, -700, 0)).toEqual({
    target: 1,
    velocity: 700 / 300,
  });
  expect(historyDismissRelease(0.8, 900, 0)).toEqual({
    target: 0,
    velocity: -3,
  });
  expect(historyDismissRelease(0.2, -700, 301)).toEqual({
    target: 0,
    duration: 40,
  });
  expect(historyDismissRelease(0, -1000, 0)).toEqual({
    target: 0,
    duration: 0,
  });
});
