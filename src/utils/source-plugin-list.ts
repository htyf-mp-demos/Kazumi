import { sourceRuleIntFieldValue } from '@/collector/parse/source-rule-values';
import { sourcePluginNameKey } from '@/content/source-plugin-lowercase';
import { sourceTrim } from '@/utils/source-string';
import { sourceListSort } from '@/utils/source-list-sort';

export const ruleSearchQuery = (query: string) =>
  sourcePluginNameKey(sourceTrim(query));

/** Source matches each field separately, preserving spaces in field values. */
export function ruleMatchesQuery(query: string, ...fields: string[]) {
  const value = ruleSearchQuery(query);
  return fields.some(field => sourcePluginNameKey(field).includes(value));
}

/** Dart compareTo compares UTF16 units; List.sort also reorders equal keys. */
export function sortRuleCatalog<T extends { name: string; lastUpdate: number }>(
  rows: T[],
  sort: 'name' | 'lastUpdate',
): T[] {
  const result = rows.slice();
  sourceListSort(result, (a, b) => {
    const x =
      sort === 'name'
        ? sourcePluginNameKey(a.name)
        : sourceRuleIntFieldValue(b, 'lastUpdate');
    const y =
      sort === 'name'
        ? sourcePluginNameKey(b.name)
        : sourceRuleIntFieldValue(a, 'lastUpdate');
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return result;
}
