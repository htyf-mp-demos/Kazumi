import { createDrpyRuleFromFile, drpyRuleUrl, downloadDrpyRule } from '@/services/script-rule-import';
import * as repository from '@/collector/http/source-rules-repo-client';
import { encodeSourcePluginState, decodeSourcePluginState } from '@/services/source-plugin-persistence';
import { parseSourceRuleInput } from '@/services/source-rule-import';

afterEach(() => jest.restoreAllMocks());

it('imports a GitHub file page as the raw script and retains the final resource base', async () => {
  const page = 'https://github.com/owner/rules/blob/main/%E6%B5%8B%E8%AF%95.js?revision=1';
  const raw = 'https://raw.githubusercontent.com/owner/rules/main/%E6%B5%8B%E8%AF%95.js?revision=1';
  const download = jest.spyOn(repository, 'requestSourceRulesRepoResource').mockResolvedValue({
    text:'export default {};',url:'https://raw.githubusercontent.com/owner/rules/main/%E6%B5%8B%E8%AF%95.js',
  });
  const input = drpyRuleUrl(page)!;
  expect(input).toEqual({url:raw,filename:'测试.js'});
  const signal = new AbortController().signal;
  const rule = await downloadDrpyRule(input,signal);
  expect(download).toHaveBeenCalledWith(raw,signal);
  expect(rule.scriptSource).toMatchObject({code:'export default {};',sourceUrl:'https://raw.githubusercontent.com/owner/rules/main/%E6%B5%8B%E8%AF%95.js'});
});

it('leaves explicit proxy and non-GitHub file links unchanged', () => {
  for (const url of [
    'https://proxy.test/https://github.com/owner/rules/blob/main/site.js?token=1',
    'https://github.com.example/owner/rules/blob/main/site.js',
    'https://raw.githubusercontent.com/owner/rules/main/site.js?token=1',
  ]) expect(drpyRuleUrl(url)).toEqual({url,filename:'site.js'});
});

it('reports an HTML error page instead of installing it as JavaScript', async () => {
  jest.spyOn(repository, 'requestSourceRulesRepoResource').mockResolvedValue({
    text:'\ufeff  <!DOCTYPE html><html><body>Access denied</body></html>',url:'https://rules.test/rule.js',
  });
  await expect(downloadDrpyRule({url:'https://rules.test/rule.js',filename:'rule.js'},new AbortController().signal))
    .rejects.toThrow(/HTML/);
});

it('creates a named drpy3 rule from a local JavaScript file and preserves the source across hydration', () => {
  const source = '\ufeff// 原规则\nexport default { title:"测试" };\n';
  const rule = createDrpyRuleFromFile('央视-dr3.JS', source);
  expect(rule.name).toBe('央视-dr3');
  expect(rule.scriptSource).toEqual({ format:'drpy3', code:source });
  const snapshot = encodeSourcePluginState({ state:{ installedRules:[rule], activeRule:null } });
  expect(decodeSourcePluginState(snapshot).state.installedRules[0].scriptSource?.code).toBe(source);
});

it('rejects missing names, non-JavaScript files and empty or oversized content', () => {
  expect(() => createDrpyRuleFromFile('.js', 'code')).toThrow(/名称/);
  expect(() => createDrpyRuleFromFile('rule.json', 'code')).toThrow(/JavaScript/);
  expect(() => createDrpyRuleFromFile('rule.js', '   ')).toThrow(/内容/);
  expect(() => createDrpyRuleFromFile('rule.js', 'a'.repeat(2 * 1024 * 1024 + 1))).toThrow(/过大/);
});

it('rejects an invalid portable script field instead of silently importing a JSON rule', () => {
  const result = parseSourceRuleInput(JSON.stringify({ name:'rule', htyfScriptSource:{ format:'unknown', code:'x' } }));
  expect(result.rules).toEqual([]);
  expect(result.failures).toHaveLength(1);
});

it('preserves an imported source URL through persistence and sharing', () => {
  const url = 'https://rules.example/dir/source.js?revision=1';
  const rule = { ...createDrpyRuleFromFile('source.js', 'export default {};'),
    scriptSource:{ format:'drpy3' as const, code:'export default {};', sourceUrl:url } };
  const snapshot = encodeSourcePluginState({state:{installedRules:[rule],activeRule:null}});
  const expected = {...rule.scriptSource, sourceUrl:'https://rules.example/dir/source.js'};
  expect(decodeSourcePluginState(snapshot).state.installedRules[0].scriptSource).toEqual(expected);
  const result = parseSourceRuleInput(JSON.stringify({name:'source',htyfScriptSource:rule.scriptSource}));
  expect(result.rules[0].scriptSource).toEqual(expected);
});

it('rejects invalid or credential-bearing source URLs', () => {
  for (const sourceUrl of ['file:///tmp/source.js','https://user:pass@example.com/a.js','https://example.com/\\evil.js']) {
    const result = parseSourceRuleInput(JSON.stringify({name:'source',htyfScriptSource:{format:'drpy3',code:'export default {};',sourceUrl}}));
    expect(result.rules).toEqual([]);
    expect(result.failures).toHaveLength(1);
  }
});
