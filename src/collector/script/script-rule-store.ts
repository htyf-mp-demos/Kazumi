/** Per-rule persisted drpy3 state. Values are serialized by the Worker so
 * synchronous store.get/set remain synchronous inside the rule. */
type Storage = { getString(key: string): string | undefined; set(key: string, value: string): void };
type Change = { key: string; value: string | null } | { key: string; remove: true };
const MAX_STORE = 1024 * 1024;
const MAX_KEY = 4096;
const PREFIX = 'kazumi-drpy3-store:v1:';

function checkedEntries(value: unknown): [string, string | null][] {
  if (!Array.isArray(value)) throw Error('规则存储数据无效');
  const seen = new Set<string>();
  return value.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' ||
        entry[0].length > MAX_KEY || seen.has(entry[0]) ||
        (entry[1] !== null && typeof entry[1] !== 'string')) throw Error('规则存储数据无效');
    if (entry[1] !== null) {
      try { JSON.parse(entry[1]); } catch { throw Error('规则存储数据无效'); }
    }
    seen.add(entry[0]);
    return [entry[0], entry[1]];
  });
}

export function createScriptRuleStore(storage: Storage, name: string) {
  const storageKey = PREFIX + JSON.stringify(name);
  const load = (): [string, string | null][] => {
    const raw = storage.getString(storageKey);
    if (raw === undefined) return [];
    if (raw.length > MAX_STORE) throw Error('规则存储数据过大');
    let data: unknown;
    try { data = JSON.parse(raw); } catch { throw Error('规则存储数据损坏'); }
    if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
        !('entries' in data)) throw Error('规则存储数据损坏');
    return checkedEntries(data.entries);
  };
  const commit = (changes: unknown): void => {
    if (!Array.isArray(changes) || changes.length > 10000) throw Error('规则存储操作无效');
    const items = new Map(load());
    for (const change of changes) {
      if (!change || typeof change !== 'object' || typeof change.key !== 'string' || change.key.length > MAX_KEY)
        throw Error('规则存储操作无效');
      if (change.remove === true && !('value' in change)) items.delete(change.key);
      else if (!('remove' in change) && 'value' in change) {
        const [entry] = checkedEntries([[change.key, change.value]]);
        items.set(entry[0], entry[1]);
      } else throw Error('规则存储操作无效');
    }
    const raw = JSON.stringify({version:1, entries:[...items]});
    if (raw.length > MAX_STORE) throw Error('规则存储空间不足');
    storage.set(storageKey, raw);
  };
  return {load, commit};
}
export type ScriptRuleStore = ReturnType<typeof createScriptRuleStore>;
export type ScriptRuleStoreChange = Change;
