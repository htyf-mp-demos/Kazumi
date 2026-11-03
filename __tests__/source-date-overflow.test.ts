import expected from '../test-support/source-date-overflow/results.json';
import { sourceCollectDate } from '@/utils/source-collect-date';
test('matches126actual Dart native date overflows, timezone conversion, range and microsecond boundaries', () => {
  for (const row of expected) {
    const value = sourceCollectDate(row.raw);
    expect(
      value === null
        ? { raw: row.raw, ok: false }
        : {
            raw: row.raw,
            ok: true,
            micros: String(value.micros),
            year: value.year,
          },
    ).toEqual(row);
  }
});
