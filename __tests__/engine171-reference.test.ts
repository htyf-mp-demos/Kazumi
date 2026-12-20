import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { globalCookieStore } from '@/collector/http/cookie-store';
import { log } from '@/services/logger';
const cases: any[] = [
  ...require('../test-support/source-engine171/cases.json'),
  ...require('../test-support/source-engine171-extra/cases.json'),
];
const source: any[] = [
  ...require('../test-support/source-engine171/source-results.json'),
  ...require('../test-support/source-engine171-extra/source-results.json'),
];
const oldFetch = globalThis.fetch,
  oldXhr = globalThis.XMLHttpRequest;
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
afterEach(() => {
  globalThis.fetch = oldFetch;
  globalThis.XMLHttpRequest = oldXhr;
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
test.each(cases)('complete actual Source engine contract: $id', async c => {
  globalThis.XMLHttpRequest = undefined as never;
  globalThis.fetch = jest.fn(
    async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (c.headerDelay)
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, c.headerDelay);
          init?.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new Error('fixture transport cancelled'));
            },
            { once: true },
          );
        });
      return {
        ok: (c.status ?? 200) < 300,
        status: c.status ?? 200,
        headers: new Headers(c.responseHeaders),
        text: async () => c.raw,
      } as Response;
    },
  );
  const rule = parsePluginRule(c.rule),
    engine = new RuleEngine(),
    controller = new AbortController();
  globalCookieStore.clear(rule.name);
  if (c.cookies)
    globalCookieStore.saveFromDocumentCookie(
      rule.name,
      'https://fixture.test/',
      Object.entries(c.cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
      c.agent,
    );
  if (c.cancelBefore) controller.abort('fixture-cancel');
  const timer =
    c.cancelMs == null
      ? undefined
      : setTimeout(() => controller.abort('fixture-cancel'), c.cancelMs);
  let actual: any;
  try {
    if (c.op === 'traceSearch')
      actual = {
        success: true,
        ...(await engine.traceSearch(rule, c.keyword, controller.signal)),
      };
    else if (c.op === 'traceRoads')
      actual = {
        success: true,
        ...(await engine.traceRoads(rule, c.source, controller.signal)),
      };
    else if (c.op === 'search')
      actual = {
        success: true,
        response: await engine.search(
          rule,
          c.keyword,
          controller.signal,
          c.shouldRethrow ?? true,
        ),
      };
    else if (c.op === 'chapter')
      actual = {
        success: true,
        roads: await engine.fetchRoads(rule, c.source, controller.signal),
      };
    else
      actual = {
        success: true,
        response: engine.tryParseHarvestedSearch(rule, c.raw),
      };
  } catch (e) {
    actual = failure(e);
  } finally {
    clearTimeout(timer);
    globalCookieStore.clear(rule.name);
  }
  const expected = source.find(v => v.id === c.id);
  if (c.id === 'api-search-status') {
    // The Flutter reference reports this API challenge as a search error.
    // The target intentionally enables the verification flow for API rules.
    expect(expected.kind).toBe('search');
    expect(actual).toEqual({
      success: false,
      kind: 'captcha',
      text: 'CaptchaRequiredException: R-api-search-status requires captcha verification',
    });
  } else {
    expect(actual).toEqual(
      Object.fromEntries(
        Object.entries(expected).filter(
          ([k]) => !['id', 'op', 'logs', 'requests'].includes(k),
        ),
      ),
    );
  }
  expect(
    jest.mocked(log).mock.calls.map(([message, level]) => ({
      level: level ?? 'info',
      message,
    })),
  ).toEqual(expected.logs);
});
test('retains historical171wire proof and its two then-unresolved XPath discrepancies separately from current regressions', () => {
  const main = require('../test-support/reference-results/engine171-real-comparison.json'),
    extra = require('../test-support/reference-results/engine171-extra-real-comparison.json');
  expect(main.sourceCases).toBe(55);
  expect(extra.sourceCases).toBe(12);
  for (const mode of ['fetch', 'xhr-js']) {
    expect(main.differences[mode].map((v: any) => v.id)).toEqual([
      'xpath-invalid-selector',
      'xpath-chapter-invalid-selector',
    ]);
    expect(extra.differences[mode]).toEqual([]);
    expect(extra.logDifferences[mode]).toEqual([]);
  }
  expect(main.nativeAccepted).toBe(false);
  expect(extra.nativeAccepted).toBe(false);
});
