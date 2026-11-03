import {
  decodeSourceRuleJson,
  isSourceRuleMap,
  SourceRuleFormatError,
  sourceRuleBool,
  sourceRuleIntField,
} from '../parse/source-rule-values';
import type { KazumiPluginListItem } from './fetch-plugin-rule';

/** PluginCatalogApi.parsePluginList plus PluginHTTPItem.fromJson. Decode raw
 * text before validating so JSON double lexemes such as 1.0 remain doubles. */
export function parseSourceRuleCatalog(raw: string) {
  return parseSourceRuleCatalogValue(decodeSourceRuleJson(raw));
}
export function parseSourceRuleCatalogValue(json: unknown): {
  items: KazumiPluginListItem[];
  skippedItems: number;
} {
  if (!Array.isArray(json))
    throw new SourceRuleFormatError('Rule catalog root must be a JSON array');
  const items: KazumiPluginListItem[] = [];
  for (const value of json) {
    if (!isSourceRuleMap(value)) continue;
    try {
      const config = value.antiCrawlerConfig;
      const anti = sourceRuleBool(
        isSourceRuleMap(config) ? config.enabled : value.antiCrawlerEnabled,
        false,
        true,
      );
      if (
        typeof value.name !== 'string' ||
        typeof value.version !== 'string' ||
        typeof value.author !== 'string' ||
        typeof value.useNativePlayer !== 'boolean'
      )
        continue;
      const item: KazumiPluginListItem = {
        name: value.name,
        version: value.version,
        author: value.author,
        useNativePlayer: value.useNativePlayer,
        lastUpdate: 0,
        antiCrawlerEnabled: anti,
      };
      item.lastUpdate = sourceRuleIntField(
        value.lastUpdate,
        0,
        item,
        'lastUpdate',
      );
      items.push(item);
    } catch {
      // Source catches the item conversion's FormatException and skips it.
    }
  }
  if (json.length && !items.length)
    throw new SourceRuleFormatError('Rule catalog contains no valid items');
  return { items, skippedItems: json.length - items.length };
}
