import { createEmptyPluginRule, pluginRuleToJson } from '@/collector/models/plugin-rule';
import { decodeSourcePluginState, encodeSourcePluginState, sourcePluginPersistence } from '@/services/source-plugin-persistence';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';

const jsonRule = { ...createEmptyPluginRule(), name:'JSON', baseUrl:'https://fixture.test' };
const scriptRule = {
  ...createEmptyPluginRule(), name:'脚本', baseUrl:'https://source.test',
  scriptSource:{ format:'drpy3' as const, code:'// 中文\nexport default {x:"\\u0000"};\n' },
};

it('preserves mixed installed and active rules in local persistence without changing JSON share encoding', () => {
  const snapshot = encodeSourcePluginState({ state:{ installedRules:[jsonRule, scriptRule], activeRule:scriptRule } });
  expect(JSON.parse(snapshot).ruleSchema).toBe(2);
  const restored = decodeSourcePluginState(snapshot);
  expect(restored.state.installedRules[0]).toEqual(jsonRule);
  expect(restored.state.installedRules[1]).toEqual(scriptRule);
  expect(restored.state.activeRule).toEqual(scriptRule);
  expect(pluginRuleToJson(scriptRule)).not.toHaveProperty('scriptSource');
});

it('persists scripts through the actual controller and hydrates the exact source bytes', async () => {
  usePluginStore.setState({ installedRules:[], activeRule:null });
  await sourcePluginController.updatePlugins([jsonRule, scriptRule]);
  const restored = await sourcePluginPersistence.getItem('kazumi-plugins');
  expect(restored?.state.installedRules[1].scriptSource).toEqual(scriptRule.scriptSource);
});

it('rejects invalid local script payloads rather than silently turning them into JSON rules', () => {
  const snapshot = encodeSourcePluginState({ state:{ installedRules:[scriptRule], activeRule:null } });
  const value = JSON.parse(snapshot);
  value.state.installedRules[0].htyfScriptSource.format = 'unknown';
  expect(() => decodeSourcePluginState(JSON.stringify(value))).toThrow(/脚本/);
  value.state.installedRules[0].htyfScriptSource = { format:'drpy3', code:'' };
  expect(() => decodeSourcePluginState(JSON.stringify(value))).toThrow(/脚本/);
});

it('rejects a bad in-memory script before writing a local snapshot', () => {
  const invalid = { ...scriptRule, scriptSource:{ format:'drpy3' as const, code:'  ' } };
  expect(() => encodeSourcePluginState({ state:{ installedRules:[invalid], activeRule:null } })).toThrow(/脚本/);
});
