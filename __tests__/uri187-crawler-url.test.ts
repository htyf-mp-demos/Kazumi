import {
  sourceDioRequestUrl,
  sourceDioEncodeMap,
} from '@/collector/http/source-dio-wire';
import { resolveRuleUrl } from '@/collector/engine/road-stage';
import { hasSourceRequestHost } from '@/collector/parse/source-request-url';
import { decodeSourceRuleJson } from '@/collector/parse/source-rule-values';

jest.mock('@/services/logger', () => ({ log: jest.fn() }));
type Case = {
  id: string;
  op: 'dio' | 'episode' | 'requestHost';
  value: string;
  base?: string;
  query?: Record<string, unknown>;
};
const pairs: [
  string,
  { id: string }[],
][] = require('../test-support/uri187-fixtures.cjs');
const cases: Case[] = [],
  expected = new Map<string, unknown>();
for (const [input, output] of pairs) {
  // Real rule JSON decoder preserves Dart Map order, including numeric keys.
  const parsed = decodeSourceRuleJson(input) as Case[];
  cases.push(
    ...parsed.filter(c => ['dio', 'episode', 'requestHost'].includes(c.op)),
  );
  for (const row of output) expected.set(row.id, row);
}
test.each(cases)('production crawler URI matches actual Dart: $id', c => {
  let observed: unknown;
  try {
    const value =
      c.op === 'dio'
        ? sourceDioRequestUrl(c.value, c.query!)
        : c.op === 'episode'
          ? resolveRuleUrl(c.base!, c.value)
          : hasSourceRequestHost(c.value);
    observed = {
      id: c.id,
      success: true,
      value,
      ...(c.op === 'dio'
        ? { encodedQuery: sourceDioEncodeMap(c.query!, true) }
        : {}),
    };
  } catch (error) {
    observed = {
      id: c.id,
      success: false,
      type: (error as Error).name,
      error: String(error),
    };
  }
  expect(observed).toEqual(expected.get(c.id));
});
