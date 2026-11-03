import results from '../test-support/source-history-hive/results.json';
import { toByteArray } from 'base64-js';
import { decodeSourceHistoryHive } from '@/utils/source-history-hive';
import {
  encodeSourceHistoryJson,
  sourceHistoryToJson,
} from '@/utils/source-history-sync';
import cases from '../test-support/source-history-hive/cases.json';
test('all complete original Hive History/Progress adapter and CRC cases match the actual Dart reader', () => {
  cases.forEach((row: any, i) => {
    const expected = results[i];
    let actual: unknown;
    try {
      const bytes = toByteArray(row.bytes ?? expected.encoded);
      actual = {
        ok: true,
        histories: decodeSourceHistoryHive(bytes).map(h =>
          JSON.parse(encodeSourceHistoryJson(sourceHistoryToJson(h))),
        ),
      };
    } catch {
      actual = { ok: false };
    }
    expect({ case: i, result: actual }).toEqual({
      case: i,
      result: expected.ok
        ? {
            ok: true,
            histories: expected.values!.map((v: any) => v.value.value),
          }
        : { ok: false },
    });
  });
});
