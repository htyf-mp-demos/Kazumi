import {
  fetchSourceCatalogRule,
  sourceCatalogRuleUrl,
} from '@/collector/plugins/source-catalog-rule';
import { pluginRuleToJson } from '@/collector/models/plugin-rule';
import {
  encodeSourceRuleJson,
  sourceRuleInt,
} from '@/collector/parse/source-rule-values';
import { useSettingsStore } from '@/stores/settings-store';
const cases: {
  id: string;
  kind: string;
  name: string;
  raw: string;
  mode: 'direct' | 'ghProxy' | 'ghfast' | 'gitcode';
  status?: number;
}[] = require('../test-support/source-rule170/cases.json');
const results: any[] = require('../test-support/source-rule170/source-results.json');
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const oldXhr = globalThis.XMLHttpRequest,
  oldFetch = globalThis.fetch;
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
afterEach(() => {
  globalThis.XMLHttpRequest = oldXhr;
  globalThis.fetch = oldFetch;
  useSettingsStore.getState().reset();
});
test.each(cases)(
  'actual Source complete getPlugin/model contract: $id',
  async c => {
    globalThis.XMLHttpRequest = FixtureXhr;
    globalThis.fetch = jest.fn();
    instances.length = 0;
    useSettingsStore.getState().set('rulesMirror', c.mode);
    const expected = results.find(r => r.id === c.id);
    expect(sourceCatalogRuleUrl(c.name)).toBe(expected.url);
    const pending = fetchSourceCatalogRule(c.name).then(
      rule => {
        const result: any = {
          success: true,
          json: encodeSourceRuleJson(pluginRuleToJson(rule)),
        };
        try {
          result.requiresNewerClient = sourceRuleInt(rule.api) > 9n;
        } catch (e) {
          result.compatibilityError = String(e);
        }
        return result;
      },
      e => ({
        success: false,
        errorType:
          e.name === 'FormatException'
            ? 'format'
            : (e.type ?? (String(e).startsWith("type '") ? 'type' : e.name)),
        ...(e.type ? { message: e.message } : {}),
        text: String(e),
        ...(Object.hasOwn(e, 'statusCode') ? { status: e.statusCode } : {}),
      }),
    );
    for (let i = 0; i < 3; i++) await Promise.resolve();
    const x = instances[0];
    expect(x.url).toBe(expected.url);
    expect(x.method).toBe('GET');
    expect(Object.keys(x.headers)).toEqual(['user-agent']);
    x.headersArrived(c.status ?? 200);
    x.complete(
      Array.from(
        new Uint8Array(
          require('node:buffer').Buffer.from(c.status === 204 ? '' : c.raw),
        ),
      ),
    );
    const contract = Object.fromEntries(
      Object.entries(expected).filter(
        ([key]) => !['id', 'kind', 'url', 'requiresEch'].includes(key),
      ),
    );
    expect(await pending).toEqual(contract);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  },
);
test('real full-model wire comparison is scoped and covers both target branches', () => {
  const p = require('../test-support/source-rule170/provenance.json'),
    c = require('../test-support/reference-results/rule170-real-comparison.json'),
    r = require('../test-support/reference-results/rule170-server-receipt.json');
  expect(c.differences).toEqual({ immediate: [], fetch: [], 'xhr-js': [] });
  expect(c.sourceCases).toBe(82);
  expect(r.httpRequests).toBe(39);
  expect(r.captureRequests).toHaveLength(69);
  expect(r.bridgeCalls).toHaveLength(13);
  expect(
    r.bridgeCalls.every(
      (v: any) =>
        v.responseType === 'base64' &&
        v.timeout === 0 &&
        v.credentials === false,
    ),
  ).toBe(true);
  expect(p.sourceEngineExecuted).toBe(false);
  expect(p.sourceFactoryRuntimeExecuted).toBe(false);
  expect(p.nativeAccepted).toBe(false);
  expect(p.nativeEchAccepted).toBe(false);
  expect(p.referenceRuntimeReproduced).toBe(true);
});

const controls: {
  id: string;
  name: string;
}[] = require('../test-support/source-rule170/control-cases.json');
const controlSource: any[] = require('../test-support/source-rule170/control-source-results.json');
test.each(controls)(
  'preserves actual Source resource path for literal/encoded control characters: $id',
  c => {
    useSettingsStore.getState().set('rulesMirror', 'direct');
    expect(sourceCatalogRuleUrl(c.name)).toBe(
      controlSource.find(r => r.id === c.id).url,
    );
  },
);
