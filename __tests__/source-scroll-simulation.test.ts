import cases from '../test-support/source-nested-scroll/simulation-cases.json';
import results from '../test-support/source-nested-scroll/simulation-results.json';
import {
  sourceScrollSimulation,
  sampleSourceScroll,
} from '@/utils/source-scroll-simulation';

test.each(['clamp', 'bounce'])(
  '%s position, derivative and completion match actual Source simulations',
  physics => {
    let checked = 0;
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i],
        expected = results[i];
      if (row.physics !== physics) continue;
      checked++;
      expect(expected.name).toBe(row.name);
      const simulation = sourceScrollSimulation(
        { ...row, physics: row.physics === 'bounce' ? 'bounce' : 'clamp' },
        row.velocity,
        row.ratio,
      );
      if (!expected.samples) {
        expect(simulation).toBeNull();
        continue;
      }
      expect(simulation).not.toBeNull();
      for (const sample of expected.samples) {
        const actual = sampleSourceScroll(simulation!, sample.time);
        expect(actual.x).toBeCloseTo(sample.x, 8);
        expect(actual.velocity).toBeCloseTo(sample.velocity, 8);
        expect(actual.done).toBe(sample.done);
      }
    }
    expect(checked).toBe(105);
  },
);
