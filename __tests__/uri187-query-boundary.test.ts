import {
  sourceUriCanParse,
  sourceUriHasRequestHost,
  sourceUriQueryEntries,
  sourceUriScheme,
  sourceUriPostUrl,
} from '@/collector/parse/source-uri';

const cases: {
  id: string;
  op: string;
  value: string;
}[] = require('../test-support/source-uri187/boundary-cases.json');
const source: {
  id: string;
  success: boolean;
  value?: unknown;
  type?: string;
  error?: string;
}[] = require('../test-support/source-uri187/boundary-source-results.json');
const operations: Record<string, (value: string) => unknown> = {
  canParse: sourceUriCanParse,
  requestHost: sourceUriHasRequestHost,
  queryEntries: sourceUriQueryEntries,
  scheme: sourceUriScheme,
  postUrl: sourceUriPostUrl,
};
test.each(cases)('production URI boundary matches actual Dart: $id', c => {
  let actual: unknown;
  try {
    actual = { id: c.id, success: true, value: operations[c.op](c.value) };
  } catch (error) {
    actual = {
      id: c.id,
      success: false,
      type: (error as Error).name,
      error: String(error),
    };
  }
  expect(actual).toEqual(source.find(row => row.id === c.id));
});
