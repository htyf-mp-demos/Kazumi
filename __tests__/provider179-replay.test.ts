import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { log } from '@/services/logger';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const cases: any[] = [
  ...require('../test-support/source-provider179/replay/cases.json'),
  ...require('../test-support/source-provider179/response-status/cases.json'),
];
const source: any[] = [
  ...require('../test-support/source-provider179/replay/source-results.json'),
  ...require('../test-support/source-provider179/response-status/source-results.json'),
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
      jest.mocked(log).mock.calls.map(([message, level]) => ({
        level: level ?? 'info',
        message,
      })),
    ).toEqual(source.find(r => r.id === c.id).logs);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  },
);
