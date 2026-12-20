import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { log } from '@/services/logger';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const cases: any[] = [
  ...require('../test-support/source-provider173/replay/cases.json'),
  ...require('../test-support/source-provider173/replay-extra/cases.json'),
];
const source: any[] = [
  ...require('../test-support/source-provider173/replay/source-results.json'),
  ...require('../test-support/source-provider173/replay-extra/source-results.json'),
];
const oldXhr = globalThis.XMLHttpRequest,
  oldFetch = globalThis.fetch;
afterEach(() => {
  globalThis.XMLHttpRequest = oldXhr;
  globalThis.fetch = oldFetch;
  jest.clearAllMocks();
});
function failure(e: any) {
  return {
    success: false,
    kind:
      (
        {
          CaptchaRequiredError: 'captcha',
          NoResultError: 'noResult',
          SearchError: 'search',
          ChapterError: 'chapter',
        } as Record<string, string>
      )[e.name] ??
      e.type ??
      e.name,
    text: String(e),
  };
}
test.each(cases)(
  'captured real provider response through actual engine: $id',
  async c => {
    globalThis.XMLHttpRequest = FixtureXhr;
    globalThis.fetch = jest.fn();
    instances.length = 0;
    const rule = parsePluginRule(c.rule),
      engine = new RuleEngine();
    const pending = (
      c.op === 'traceSearch'
        ? engine.traceSearch(rule, c.keyword)
        : engine.traceRoads(rule, c.source)
    ).then(v => ({ success: true, ...v }), failure);
    for (let n = 0; n < 5; n++) await Promise.resolve();
    const x = instances[0];
    expect(x).toBeDefined();
    x.headersArrived(
      c.status,
      Object.entries(c.responseHeaders)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\r\n'),
    );
    x.complete(
      Array.from(
        require('node:buffer').Buffer.from(c.responseBodyBase64, 'base64'),
      ),
    );
    const expected = Object.fromEntries(
      Object.entries(source.find(r => r.id === c.id)).filter(
        ([k]) => !['id', 'op', 'requests', 'logs'].includes(k),
      ),
    );
    expect(await pending).toEqual(expected);
    expect(
      jest
        .mocked(log)
        .mock.calls.map(([message, level]) => ({
          level: level ?? 'info',
          message,
        })),
    ).toEqual(source.find(r => r.id === c.id).logs);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  },
);
test('real IO proof retains observed live network differences and scopes captured replay', () => {
  const main = require('../test-support/reference-results/provider173-replay-real-comparison.json'),
    extra = require('../test-support/reference-results/provider173-replay-extra-real-comparison.json');
  expect(main.sourceCases).toBe(31);
  expect(extra.sourceCases).toBe(2);
  for (const proof of [main, extra]) {
    expect(proof.differences).toEqual({ fetch: [], 'xhr-js': [] });
    expect(proof.logDifferences).toEqual({ fetch: [], 'xhr-js': [] });
    expect(proof.nativeAccepted).toBe(false);
  }
  const target = require('../test-support/reference-results/provider173/live-results.json'),
    original = require('../test-support/reference-results/provider173/source-live-corrected.json');
  expect(target.results).toHaveLength(18);
  expect(target.results.filter((r: any) => r.search.success)).toHaveLength(15);
  expect(original.results.filter((r: any) => r.search.success)).toHaveLength(
    16,
  );
  expect(
    target.results.find((r: any) => r.name === 'xfdmnext').search.success,
  ).toBe(false);
  expect(
    original.results.find((r: any) => r.name === 'xfdmnext').search.success,
  ).toBe(true);
});
