import { parseSourceRuleCatalog } from '@/collector/plugins/source-rule-catalog';
import {
  sourceRuleIntFieldValue,
  encodeSourceRuleJson,
} from '@/collector/parse/source-rule-values';
import { sortRuleCatalog } from '@/utils/source-plugin-list';
import { rulesRepoUrl } from '@/services/network-acceleration';
import { useSettingsStore } from '@/stores/settings-store';
type Case = {
  id: string;
  kind: string;
  raw?: string;
  sort?: boolean;
  mode?: 'direct' | 'ghProxy' | 'ghfast' | 'gitcode';
  url?: string;
};
const cases: Case[] = require('../test-support/source-repo168/cases.json');
const source: any[] = require('../test-support/source-repo168/source-results.json');
const comparison = require('../test-support/reference-results/repo168-real-comparison.json');
const receipt = require('../test-support/reference-results/repo168-server-receipt.json');
afterEach(() => useSettingsStore.getState().reset());
test.each(cases.filter(c => c.kind !== 'wire'))(
  'matches actual original Dart public parse/URL result: $id',
  c => {
    const expected = source.find(r => r.id === c.id);
    if (c.kind === 'mirror') {
      useSettingsStore.getState().set('rulesMirror', c.mode!);
      expect(rulesRepoUrl(c.url!)).toBe(expected.url);
      expect(expected.requiresEch).toBe(
        c.mode === 'ghProxy' &&
          c.url!.startsWith(
            'https://raw.githubusercontent.com/Predidit/KazumiRules/main/',
          ),
      );
      return;
    }
    let result;
    try {
      const p = parseSourceRuleCatalog(c.raw!);
      const items = c.sort ? sortRuleCatalog(p.items, 'lastUpdate') : p.items;
      result = {
        success: true,
        items: items.map(i => ({
          name: i.name,
          version: i.version,
          author: i.author,
          useNativePlayer: i.useNativePlayer,
          lastUpdate: sourceRuleIntFieldValue(i, 'lastUpdate').toString(),
          antiCrawlerEnabled: i.antiCrawlerEnabled,
        })),
        skippedItems: p.skippedItems,
      };
    } catch (error) {
      const e = error as Error;
      result = {
        success: false,
        errorType: e.name === 'FormatException' ? 'format' : e.name,
        text: String(e),
      };
    }
    const contract = Object.fromEntries(
      Object.entries(expected).filter(
        ([key]) => !['id', 'kind', 'elapsedMs'].includes(key),
      ),
    );
    expect(result).toEqual(contract);
  },
);
test('each real target repository transport restores10of11public wire contracts;the bridge is explicitly non-native', () => {
  expect(comparison.sourceCases).toBe(50);
  expect(comparison.inputsUnchangedDuringExecution).toBe(true);
  expect(comparison.nativeAccepted).toBe(false);
  expect(comparison.requiresEchEquivalent).toBe(false);
  expect(comparison.differences.immediate).toEqual([]);
  for (const mode of ['fetch', 'xhr-js']) {
    expect(comparison.differences[mode].map((d: any) => d.id)).toEqual([
      'catalog-slow-headers',
    ]);
    expect(
      comparison.records.filter((r: any) => r.kind === 'wire'),
    ).toHaveLength(11);
  }
  expect(receipt.httpRequests).toBe(33);
  expect(receipt.bridgeCalls).toHaveLength(11);
  expect(
    receipt.bridgeCalls.every(
      (c: any) =>
        c.responseType === 'base64' &&
        c.incremental === true &&
        c.timeout === 0 &&
        c.credentials === false,
    ),
  ).toBe(true);
  for (const mode of ['source', 'fetch', 'xhr-js'])
    expect(receipt.requests.filter((r: any) => r.client === mode)).toHaveLength(
      11,
    );
});
test('real observable receive timing matches while slow pre-header behavior remains contradictory', () => {
  const records = comparison.records;
  for (const mode of ['source', 'fetch', 'xhr-js']) {
    expect(
      records.find((r: any) => r.id === 'catalog-continuous')[mode].elapsedMs,
    ).toBeGreaterThanOrEqual(17500);
    const timeout = records.find((r: any) => r.id === 'catalog-first-body-gap')[
      mode
    ];
    expect(timeout.errorType).toBe('receiveTimeout');
    expect(timeout.status).toBeNull();
    expect(timeout.elapsedMs).toBeGreaterThanOrEqual(11500);
    expect(timeout.elapsedMs).toBeLessThanOrEqual(13500);
  }
  const slow = records.find((r: any) => r.id === 'catalog-slow-headers');
  expect(slow.source.errorType).toBe('receiveTimeout');
  expect(slow.fetch.success).toBe(true);
  expect(slow['xhr-js'].success).toBe(true);
});
test('runtime claims remain scoped to actual original methods and explicit controlled ports', () => {
  const p = require('../test-support/source-repo168/provenance.json');
  expect(p.sourceActualParserCases).toBe(31);
  expect(p.sourceCaptureOnlyMirrorCases).toBe(8);
  expect(p.sourceDartIoCases).toBe(11);
  expect(p.nativeAccepted).toBe(false);
  expect(p.sourceFactoryRuntimeExecuted).toBe(false);
  expect(p.sourcePluginModelRuntimeExecuted).toBe(false);
  expect(p.referenceRuntimeReproduced).toBe(true);
});
test('unsafe timestamps retain Source int64 ordering and raw JSON digits', () => {
  const c = cases.find(c => c.id === 'sort-unsafe-adjacent')!;
  const p = parseSourceRuleCatalog(c.raw!);
  expect(p.items[0].lastUpdate).toBe(p.items[1].lastUpdate);
  expect(sortRuleCatalog(p.items, 'lastUpdate').map(i => i.name)).toEqual([
    'higher',
    'lower',
  ]);
  expect(encodeSourceRuleJson(p.items)).toContain('9007199254740993');
});
test('a changed timestamp does not reuse its old hidden int64 value', () => {
  const c = cases.find(c => c.id === 'sort-unsafe-adjacent')!;
  const item = parseSourceRuleCatalog(c.raw!).items[1];
  item.lastUpdate = 5;
  expect(sourceRuleIntFieldValue(item, 'lastUpdate')).toBe(5n);
  expect(encodeSourceRuleJson(item)).toContain('"lastUpdate":5');
});
