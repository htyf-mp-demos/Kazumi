import { getRandomUserAgent } from '@/collector/http/headers';
import type { PluginRule } from '@/collector/models/plugin-rule';

/** The host supplies current rules without making the download manager import
 * the plugin store (whose collector provider already owns this manager). */
export type DownloadRule = Pick<PluginRule, 'userAgent' | 'referer' | 'adBlocker' | 'scriptSource'>;
type RuleProvider = (name: string) => DownloadRule | undefined;
let provider: RuleProvider | undefined;
export function configureDownloadRuleProvider(next?: RuleProvider) {
  provider = next;
}
export function currentDownloadRule(name: string) {
  return { configured: Boolean(provider), rule: provider?.(name) };
}
export function downloadRuleHeaders(rule: DownloadRule): Record<string, string> {
  return {
    'user-agent': rule.userAgent || getRandomUserAgent(),
    ...(rule.referer ? { referer: rule.referer } : {}),
  };
}
