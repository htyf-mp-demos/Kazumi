import {
  parsePluginRule,
  pluginRuleToJson,
  createEmptyPluginRule,
} from '@/collector/models/plugin-rule';
import {
  decodeSourceRuleJson,
  encodeSourceRuleJson,
  sourceRuleInt,
} from '@/collector/parse/source-rule-values';
import {
  parseSourceRuleInput,
  kazumiRuleLinkToJson,
  jsonToKazumiRuleLink,
} from '@/services/source-rule-import';
import { sourceRuleUppercase } from '@/content/source-rule-uppercase';
type Case = {
  kind: 'dto' | 'template' | 'import' | 'encode' | 'decode';
  text: string;
};
const cases: Case[] = require('../test-support/source-rule-import/cases.json');
const results: unknown[] = require('../test-support/source-rule-import/results.json');
function run(c: Case) {
  try {
    if (c.kind === 'decode')
      return { ok: true, text: kazumiRuleLinkToJson(c.text) };
    if (c.kind === 'encode')
      return { ok: true, text: jsonToKazumiRuleLink(c.text) };
    if (c.kind === 'import') {
      const result = parseSourceRuleInput(c.text),
        value: Record<string, unknown> = {
          ok: true,
          duplicates: result.duplicates,
          failures: result.failures,
        };
      try {
        value.encoded = encodeSourceRuleJson(
          result.rules.map(pluginRuleToJson),
        );
      } catch (error) {
        value.encodeError = String(error);
      }
      return value;
    }
    const rule =
        c.kind === 'template'
          ? createEmptyPluginRule()
          : parsePluginRule(
              decodeSourceRuleJson(c.text) as Record<string, unknown>,
            ),
      value: Record<string, unknown> = { ok: true };
    try {
      value.encoded = encodeSourceRuleJson(pluginRuleToJson(rule));
    } catch (error) {
      value.encodeError = String(error);
    }
    try {
      value.requiresNewer = sourceRuleInt(rule.api) > 9n;
    } catch (error) {
      value.requiresError = String(error);
    }
    return value;
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}
for (const kind of ['template', 'dto', 'import', 'decode', 'encode'])
  it(`matches actual complete Dart ${kind} outputs and error text`, () => {
    for (let index = 0; index < cases.length; index++)
      if (cases[index].kind === kind)
        expect({
          index,
          input: cases[index],
          output: run(cases[index]),
        }).toEqual({ index, input: cases[index], output: results[index] });
  });

it('matches every generated installed-Dart uppercase scalar in a surrounding method string', () => {
  const mappings: [
    number,
    number,
  ][] = require('../test-support/source-rule-import/uppercase.json');
  expect(mappings).toHaveLength(1031);
  for (const [from, to] of mappings)
    expect(sourceRuleUppercase('a' + String.fromCodePoint(from) + 'i')).toBe(
      'A' + String.fromCodePoint(to) + 'I',
    );
});
