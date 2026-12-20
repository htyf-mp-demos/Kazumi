import { sourceDioRequestUrl } from '../http/source-dio-wire';
import { requestSourceRulesRepoText } from '../http/source-rules-repo-client';
import { rulesRepoUrl } from '@/services/network-acceleration';
import {
  decodeSourceRuleJson,
  isSourceRuleMap,
  SourceRuleFormatError,
} from '../parse/source-rule-values';
import { configuredRuleUrl } from './rules-repository-config';
import { parsePluginRule } from '../models/plugin-rule';

/** PluginCatalogApi.getPlugin concatenates the catalog name before Dio parses
 * its URI. Encoding the whole name as one segment changes nested filenames,
 * percent escapes,query/fragment and dot paths. Mirror selection observes the
 * resulting URI;this canonical entry does not run generic GitHub HEAD races. */
export function sourceCatalogRuleUrl(name: string): string {
  return rulesRepoUrl(
    sourceDioRequestUrl(
      `https://raw.githubusercontent.com/Predidit/KazumiRules/main/${name}.json`,
      {},
    ),
  );
}
/** Full rule parsing is shared with import/editor/storage. ECH/native network
 * fidelity remains an explicit platform gap in the repository transport. */
export async function fetchSourceCatalogRule(
  name: string,
  signal?: AbortSignal,
  repository?: string,
) {
  const raw = await requestSourceRulesRepoText(
    repository === undefined
      ? sourceCatalogRuleUrl(name)
      : rulesRepoUrl(configuredRuleUrl(repository, name)),
    signal,
  );
  const json = decodeSourceRuleJson(raw);
  if (!isSourceRuleMap(json))
    throw new SourceRuleFormatError(`Rule ${name} must be a JSON object`);
  return parsePluginRule(json);
}
