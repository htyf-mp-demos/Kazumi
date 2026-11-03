import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { storage } from '@/services/storage';
import {
  parsePluginRule,
  pluginRuleToJson,
  type PluginRule,
} from '@/collector/models/plugin-rule';
import {
  decodeSourceRuleJson,
  encodeSourceRuleJson,
  isSourceRuleMap,
} from '@/collector/parse/source-rule-values';
import { decodeRuleJson } from '@/collector/parse/rule-json';
import { validateScriptSource } from '@/collector/script/script-source';

type PluginSnapshot = {
  installedRules: PluginRule[];
  activeRule: PluginRule | null;
};
const hasScriptField = (value: object) => Object.prototype.hasOwnProperty.call(value, 'htyfScriptSource');
function localRuleToJson(rule: PluginRule): Record<string, unknown> {
  const json = pluginRuleToJson(rule);
  if (rule.scriptSource !== undefined)
    json.htyfScriptSource = validateScriptSource(rule.scriptSource);
  return json;
}
/** Store Source DTOs rather than class-shaped approximations. The outer envelope
 * remains private to the existing HTYF namespace; no cloud/protocol is changed.
 */
export function encodeSourcePluginState(
  value: StorageValue<PluginSnapshot>,
): string {
  const rules = value.state.installedRules.map(localRuleToJson);
  const active = value.state.activeRule ? localRuleToJson(value.state.activeRule) : null;
  const hasScript = rules.some(hasScriptField) || (active !== null && hasScriptField(active));
  return encodeSourceRuleJson({
    state: {
      installedRules: rules,
      activeRule: active,
    },
    version: value.version ?? 0,
    ruleSchema: hasScript ? 2 : 1,
  });
}
export function decodeSourcePluginState(
  content: string,
): StorageValue<PluginSnapshot> {
  const envelope = decodeRuleJson(content),
    raw = decodeSourceRuleJson(content);
  if (
    !isSourceRuleMap(envelope) ||
    !isSourceRuleMap(raw) ||
    !isSourceRuleMap(raw.state)
  )
    throw Error('Invalid Kazumi rule snapshot');
  const legacy = envelope.ruleSchema !== 1 && envelope.ruleSchema !== 2;
  const fromRow = (value: unknown): PluginRule => {
    if (!isSourceRuleMap(value))
      throw Error('Invalid Kazumi rule snapshot row');
    // Known former HTYF envelope stored typed rule objects with baseUrl.
    // This adapter is scoped to that local envelope, never Source imports.
    const rule = parsePluginRule(
      legacy ? { ...value, baseURL: value.baseUrl ?? value.baseURL } : value,
    );
    if (envelope.ruleSchema === 2 && hasScriptField(value))
      rule.scriptSource = validateScriptSource(value.htyfScriptSource);
    return rule;
  };
  const rows = raw.state.installedRules;
  if (!Array.isArray(rows)) throw Error('Invalid Kazumi rule snapshot list');
  return {
    state: {
      installedRules: rows.map(fromRow),
      activeRule:
        raw.state.activeRule == null ? null : fromRow(raw.state.activeRule),
    },
    version: typeof envelope.version === 'number' ? envelope.version : 0,
  };
}
export const sourcePluginPersistence: PersistStorage<PluginSnapshot> = {
  getItem: name => {
    const raw = storage.getString(name);
    return raw === undefined ? null : decodeSourcePluginState(raw);
  },
  setItem: (name, value) => storage.set(name, encodeSourcePluginState(value)),
  removeItem: name => storage.remove(name),
};
