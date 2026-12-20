import { configuredRuleUrl, normalizeRulesRepository, OFFICIAL_RULES_ROOT } from '@/collector/plugins/rules-repository-config';

it('normalizes an index and preserves proxy path separators', () => {
  const repository = normalizeRulesRepository(' https://proxy.test/https://example.test/rules/INDEX.JSON ');
  expect(repository).toBe('https://proxy.test/https://example.test/rules/');
  expect(configuredRuleUrl(repository, '子/规则?')).toBe(
    repository + '%E5%AD%90%2F%E8%A7%84%E5%88%99%3F.json',
  );
  expect(normalizeRulesRepository(OFFICIAL_RULES_ROOT + 'index.json')).toBe('');
});

it.each([
  'file:///rules', 'https://user:pass@example.test/rules',
  'https://example.test/rules?', 'https://github.com/a/b', 'https://example.test/rule.json',
])('rejects invalid repository %s', value => {
  expect(() => normalizeRulesRepository(value)).toThrow();
});
