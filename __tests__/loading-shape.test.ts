import { loadingShapePath, LOADING_CYCLE_MS } from '@/components/loading-shape';
import samples from '../.htyf-migration/evidence/flutter-reference/loading-samples.json';
it('matches intermediate cubic coordinates independently exported by Flutter Morph', () => {
  expect(LOADING_CYCLE_MS).toBe(4550);
  for (let index = 0; index < 7; index++) {
    const actual = loadingShapePath((index + 0.375) / 7)
      .match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!
      .map(Number);
    expect(actual.length).toBe(samples[index].length);
    samples[index].forEach((value, i) =>
      expect(actual[i]).toBeCloseTo(value, 9),
    );
  }
});
