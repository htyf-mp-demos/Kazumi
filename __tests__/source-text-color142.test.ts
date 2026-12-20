import { sourceParagraphColor } from '@/utils/source-colored-paragraph';
import { sourceRgbaHex } from '@/utils/source-implicit-decoration';
const cases: any[] = require('../test-support/source-text-color142/cases.json');
const results: any[] = require('../test-support/source-text-color142/results.json');
it.each(['bytes', 'boundaries', 'explicit', 'transitions'])(
  'matches actual Source text ARGB encoding for every %s vector',
  group => {
    const vectors = cases.filter(c => c.group === group);
    expect(vectors.length).toBeGreaterThan(0);
    for (const c of vectors) {
      const expected = results.find(r => r.id === c.id),
        color = sourceParagraphColor(c.rgba);
      // Pinned native typed-array path multiplies floats by255, then converts
      // to the unsigned SkColor components. C++ probe verifies this boundary.
      const bytes = [...color].map(v => Math.trunc(Math.fround(v * 255)));
      expect(bytes).toEqual(expected.rgbaBytes);
      expect(expected.encoded[1] >>> 0).toBe(expected.argb);
      expect(expected.encoded[0]).toBe(2);
      expect(expected.encoded.slice(2)).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(c.rgba).toEqual(expected.rgba);
      expect(sourceRgbaHex(c.rgba)).toBe(
        '#' + bytes.map(n => n.toString(16).padStart(2, '0')).join(''),
      );
    }
  },
);
it('rounds only at the paint boundary without mutating raw controller channels', () => {
  const raw = [0.1, 0.2, 0.3, 0.5] as const;
  const color = sourceParagraphColor(raw);
  expect([...color].map(v => Math.round(v * 255))).toEqual([26, 51, 77, 128]);
  expect(raw).toEqual([0.1, 0.2, 0.3, 0.5]);
  expect(color).toBeInstanceOf(Float32Array);
});
it('retains the actual C++ bridge counterexamples and all corrected exact-byte outcomes', () => {
  const cpp = require('../test-support/reference-results/text142-native-result.json');
  expect(cpp.cases).toBe(1045);
  expect(cpp.passedCases).toBe(1045);
  expect(cpp.previousCases).toBe(1043);
  expect(cpp.previousCounterexamples).toBe(780);
  for (const r of cpp.records) {
    expect(r.actual).toBe(r.expected);
    expect([...sourceParagraphColor(r.rgba)]).toEqual(r.transport);
  }
});
