import {
  ApiRuleFormatError,
  jsonPath,
  prepareApiRuleRequest,
  validateApiJsonPath,
  type ApiRequestConfig,
} from '@/collector/engine/api-stage';
import {
  decodeRuleJson,
  RuleJsonFormatError,
} from '@/collector/parse/rule-json';

const fs = require('node:fs');
const read = (name: string) =>
  decodeRuleJson(
    fs.readFileSync(`test-support/source-api-contract/${name}.json`, 'utf8'),
  );
type Result = { value?: unknown; error?: string };
const cases = read('cases') as {
  paths: { id: string; expression: string; document: unknown }[];
  requests: {
    id: string;
    config: ApiRequestConfig;
    variables: Record<string, unknown>;
  }[];
  json: { id: string; text: string }[];
};
const source = read('results') as {
  paths: { id: string; validation: Result; read: Result }[];
  requests: { id: string; result: Result }[];
  json: {
    id: string;
    result: {
      value: {
        jsonError?: { message: string; offset: number; display: string };
        jsonValue?: unknown;
      };
    };
  }[];
};
const attempt = (work: () => unknown): Result => {
  try {
    return { value: work() };
  } catch (error) {
    return {
      error:
        error instanceof ApiRuleFormatError
          ? `ApiRuleFormatException: ${error.message}`
          : String(error),
    };
  }
};
it.each(cases.paths)(
  'matches the Source validation stage for $id: $expression',
  item => {
    expect(
      attempt(() => {
        validateApiJsonPath(item.expression);
        return null;
      }),
    ).toEqual(source.paths.find(c => c.id === item.id)!.validation);
  },
);
it.each(cases.paths)(
  'matches Source JSONPath values, ordering and read errors for $id: $expression',
  item => {
    expect(attempt(() => jsonPath(item.document, item.expression))).toEqual(
      source.paths.find(c => c.id === item.id)!.read,
    );
  },
);
it.each(cases.requests)(
  'matches Source request preparation without HTTP for $id',
  item => {
    expect(
      attempt(() => prepareApiRuleRequest(item.config, item.variables)),
    ).toEqual(source.requests.find(c => c.id === item.id)!.result);
  },
);
it.each(cases.json)(
  'matches Dart JSON values and complete syntax diagnostics for $id',
  item => {
    const expected = source.json.find(c => c.id === item.id)!.result.value;
    if (expected.jsonError) {
      let actual: unknown;
      try {
        decodeRuleJson(item.text);
      } catch (error) {
        actual = error;
      }
      expect(actual).toBeInstanceOf(RuleJsonFormatError);
      const error = actual as RuleJsonFormatError;
      expect({
        message: error.message,
        offset: error.offset,
        display: error.toString(),
      }).toEqual(expected.jsonError);
    } else if ((expected.jsonValue as { nonFinite?: string })?.nonFinite) {
      expect(String(decodeRuleJson(item.text))).toBe(
        (expected.jsonValue as { nonFinite: string }).nonFinite,
      );
    } else expect(decodeRuleJson(item.text)).toEqual(expected.jsonValue);
  },
);
it('preserves numeric object-key order and keeps prototype-named fields ordinary JSON data', () => {
  const ordered = decodeRuleJson('{"2":"two","1":"one","*":"star"}');
  expect(jsonPath(ordered, '$[*]')).toEqual(['two', 'one', 'star']);
  const data = decodeRuleJson('{"__proto__":{"x":1},"constructor":"field"}');
  expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
  expect(jsonPath(data, "$['__proto__'].x")).toEqual([1]);
  expect(jsonPath(data, "$['constructor']")).toEqual(['field']);
  expect(
    attempt(() =>
      prepareApiRuleRequest({ url: 'https://example.com/@toString' }, {}),
    ).error,
  ).toBe('ApiRuleFormatException: 缺少模板变量 @toString');
});
