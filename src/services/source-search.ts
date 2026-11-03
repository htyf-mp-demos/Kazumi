import type { PluginRule, SearchAllResult } from '@/collector';
import type { PluginSearchResponse } from '@/collector/models/search-item';
import { log } from './logger';
import {
  sourcePluginValidity,
  type SourcePluginValidityTracker,
} from './source-plugin-validity';

export type SourceSearchGroup = SearchAllResult & { keyword: string };
type Search = (
  rule: PluginRule,
  keyword: string,
  signal: AbortSignal,
) => Promise<PluginSearchResponse>;

/** Source PluginSearchService: replacement queries invalidate only that source. */
export class SourceSearchSession {
  private requests = new Map<string, symbol>();
  private control = new AbortController();
  private scriptControls = new Map<string, AbortController>();
  private responses = new Map<string, PluginSearchResponse[]>();
  private keywords = new Map<string, string>();
  private disposed = false;
  constructor(
    private search: Search,
    private publish: (
      group:
        | SourceSearchGroup
        | { pluginName: string; keyword: string; status: 'pending' },
    ) => void,
    private validity: Pick<
      SourcePluginValidityTracker,
      'markSearchValid'
    > = sourcePluginValidity,
    private report: (message: string, level: 'info' | 'warning') => void = log,
  ) {}
  async query(rule: PluginRule, keyword: string) {
    if (this.disposed) return;
    this.responses.delete(rule.name);
    this.keywords.set(rule.name, keyword);
    this.publish({
      pluginName: rule.name,
      keyword,
      status: 'pending',
    });
    await this.execute(rule, keyword);
  }
  /** Source queryAllSource snapshots rules and publishes every pending status
   * before dispatching concurrent searches. Initial keywords are not trimmed. */
  async queryAll(rules: readonly PluginRule[], keyword: string) {
    if (this.disposed) return;
    this.responses.clear();
    const snapshot = [...rules];
    for (const rule of snapshot) {
      this.keywords.set(rule.name, keyword);
      this.publish({ pluginName: rule.name, keyword, status: 'pending' });
    }
    await Promise.all(snapshot.map(rule => this.execute(rule, keyword)));
  }
  private combined(ruleName: string) {
    const seen = new Set<string>();
    return (this.responses.get(ruleName) ?? []).flatMap(response =>
      response.data.filter(item => {
        if (seen.has(item.src)) return false;
        seen.add(item.src);
        return true;
      }),
    );
  }
  private async execute(rule: PluginRule, keyword: string) {
    if (this.disposed) return;
    const owner = Symbol();
    this.requests.set(rule.name, owner);
    // Script workers execute calls serially. Stop an obsolete search before
    // submitting its replacement so it cannot block the latest keyword.
    this.scriptControls.get(rule.name)?.abort();
    this.scriptControls.delete(rule.name);
    const scriptControl = rule.scriptSource ? new AbortController() : undefined;
    if (scriptControl) this.scriptControls.set(rule.name, scriptControl);
    let result: SourceSearchGroup;
    try {
      const response = await this.search(rule, keyword, scriptControl?.signal ?? this.control.signal);
      if (this.disposed || this.requests.get(rule.name) !== owner) return;
      if (response.data.length) this.validity.markSearchValid(rule.name);
      const responses = this.responses.get(rule.name) ?? [];
      responses.push(response);
      this.responses.set(rule.name, responses);
      result = {
        pluginName: rule.name,
        keyword,
        status: 'success',
        response: { ...response, data: this.combined(rule.name) },
      };
    } catch (error) {
      if (this.disposed || this.requests.get(rule.name) !== owner) return;
      const name = error instanceof Error ? error.name : '';
      const errorRule =
        ['CaptchaRequiredError', 'NoResultError', 'SearchError'].includes(
          name,
        ) &&
        error &&
        typeof error === 'object' &&
        'pluginName' in error &&
        typeof error.pluginName === 'string'
          ? error.pluginName
          : rule.name;
      try {
        this.report(
          name === 'CaptchaRequiredError'
            ? `PluginSearchService: captcha required for ${errorRule}`
            : name === 'NoResultError'
              ? `PluginSearchService: no results for ${errorRule}`
              : `PluginSearchService: search error for ${errorRule}`,
          name === 'CaptchaRequiredError' || name === 'NoResultError'
            ? 'info'
            : 'warning',
        );
      } catch {
        // Error reporting is secondary to publishing a retryable result.
      }
      result = {
        pluginName: errorRule,
        keyword: this.keywords.get(errorRule) ?? keyword,
        status:
          name === 'CaptchaRequiredError'
            ? 'captcha'
            : name === 'NoResultError'
              ? 'noResult'
              : 'error',
        response: { pluginName: errorRule, data: this.combined(errorRule) },
        error,
      };
    } finally {
      if (scriptControl && this.scriptControls.get(rule.name) === scriptControl)
        this.scriptControls.delete(rule.name);
    }
    if (!this.disposed && this.requests.get(rule.name) === owner)
      this.publish(result);
  }
  /** Source PluginSearchService directly applies harvested search HTML without
   * a pending/network round trip. The caller parses it through the real engine;
   * existing query ownership is intentionally unchanged, as in Source. */
  applyHarvested(
    rule: PluginRule,
    keyword: string,
    response: PluginSearchResponse | null,
  ) {
    if (this.disposed || response === null) return false;
    this.responses.set(rule.name, [response]);
    this.validity.markSearchValid(rule.name);
    this.publish({
      pluginName: rule.name,
      keyword,
      status: 'success',
      response: { ...response, data: this.combined(rule.name) },
    });
    return true;
  }
  dispose() {
    this.disposed = true;
    this.control.abort();
    for (const control of this.scriptControls.values()) control.abort();
    this.scriptControls.clear();
    this.requests.clear();
    this.responses.clear();
  }
}
