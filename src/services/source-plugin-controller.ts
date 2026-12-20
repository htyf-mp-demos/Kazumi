import type { PluginRule } from '@/collector/models/plugin-rule';
import type { KazumiPluginListItem } from '@/collector/plugins/fetch-plugin-rule';
import { PLUGIN_API_LEVEL } from '@/collector/constants';
import { sourceTrim } from '@/utils/source-string';
import { sourcePluginNameKey } from '@/content/source-plugin-lowercase';
import {
  validateRuleBase,
  validateRuleChapter,
  validateRuleSearch,
} from '@/services/rules';

export type PluginUpdateResult =
  | 'updated'
  | 'requiresNewerClient'
  | 'failed'
  | 'notNewer';
export type PluginUpdateAvailability =
  | 'unknown'
  | 'notInCatalog'
  | 'latest'
  | 'updatable';
export type PluginBatchUpdateResult = {
  candidates: number;
  updated: number;
  requiresNewerClient: number;
  failed: number;
  notNewer: number;
};
export const PLUGIN_CATALOG_MAX_AGE = 5 * 60 * 1000;
/** Source pluginNameKey does not trim names. Catalog spelling remains authoritative. */
export const ruleNameKey = sourcePluginNameKey;

function sourceInt(text: string): bigint {
  const value = sourceTrim(text);
  if (!/^[+-]?(?:0[xX][\da-fA-F]+|\d+)$/.test(value))
    throw Error('Invalid int');
  const negative = value.startsWith('-');
  let n = BigInt(value.replace(/^[+-]/, ''));
  if (/^[+]?0[xX]/.test(value)) {
    if (n > 0xffffffffffffffffn) throw Error('int overflow');
    n = BigInt.asIntN(64, n);
  } else {
    if (negative) n = -n;
    if (n < -0x8000000000000000n || n > 0x7fffffffffffffffn)
      throw Error('int overflow');
  }
  return n;
}
/** needUpdate parses only the segments reached before its first comparison. */
export function remoteRuleIsNewer(local: string, remote: string): boolean {
  const a = local.split('.'),
    b = remote.split('.');
  try {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = i < a.length ? sourceInt(a[i]) : 0n;
      const y = i < b.length ? sourceInt(b[i]) : 0n;
      if (y > x) return true;
      if (y < x) return false;
    }
    return false;
  } catch {
    return local !== remote;
  }
}

type CatalogState = { items: KazumiPluginListItem[]; updatedAt: number | null };
export type SourcePluginPorts = {
  readRules: () => PluginRule[];
  publishRules: (rules: PluginRule[]) => void;
  persistRules: (rules: PluginRule[]) => void | Promise<void>;
  readCatalog: () => CatalogState;
  publishCatalog: (items: KazumiPluginListItem[], at: number) => void;
  readRepository?: () => string;
  loadCatalog: (repository?: string) => Promise<KazumiPluginListItem[]>;
  loadRule: (name: string, repository?: string) => Promise<PluginRule>;
  reportError: (message: string, error: unknown) => void;
  now?: () => number;
};
type Attempt = { result: PluginUpdateResult; plugin?: PluginRule };

/** Source PluginsController: shared catalog, one mutation queue, bounded prepare,
 * one batch persistence and optimistic reorder with revision-guarded rollback.
 * Platform file storage is a port; controller logic does not own UI lifetimes.
 */
export class SourcePluginController {
  private catalogRevision = 0;
  private catalogRequest?: Promise<void>;
  private tail: Promise<void> = Promise.resolve();
  private reorderRevision = 0;
  constructor(private readonly ports: SourcePluginPorts) {}

  /** Detaches the active request when the configured catalog is replaced. */
  invalidateCatalog() {
    this.catalogRevision++;
    this.catalogRequest = undefined;
  }
  refreshCatalog(): Promise<void> {
    if (this.catalogRequest) return this.catalogRequest;
    const repository = this.ports.readRepository?.();
    const revision = this.catalogRevision;
    const request = (async () => {
      try {
        const rows = await this.ports.loadCatalog(repository);
        if (revision === this.catalogRevision && repository === this.ports.readRepository?.())
          this.ports.publishCatalog(rows, (this.ports.now ?? Date.now)());
      } catch (error) {
        this.ports.reportError('Plugin: failed to refresh rule catalog', error);
        throw error;
      }
    })();
    this.catalogRequest = request;
    const clear = () => {
      if (this.catalogRequest === request) this.catalogRequest = undefined;
    };
    void request.then(clear, clear);
    return request;
  }
  get isCatalogFresh(): boolean {
    const at = this.ports.readCatalog().updatedAt;
    return (
      at !== null &&
      (this.ports.now ?? Date.now)() - at < PLUGIN_CATALOG_MAX_AGE
    );
  }
  ensureCatalog(): Promise<void> {
    return this.isCatalogFresh ? Promise.resolve() : this.refreshCatalog();
  }
  async checkStartup(enabled: boolean): Promise<number> {
    if (!enabled) return 0;
    await this.refreshCatalog();
    return this.updatableNames().length;
  }
  private catalogByName() {
    return new Map(
      this.ports.readCatalog().items.map(row => [ruleNameKey(row.name), row]),
    );
  }
  updateStatus(plugin: PluginRule): PluginUpdateAvailability {
    // The KazumiRules catalog describes JSON rules, not independent scripts.
    if (plugin.scriptSource) return 'notInCatalog';
    if (this.ports.readCatalog().updatedAt === null) return 'unknown';
    const remote = this.catalogByName().get(ruleNameKey(plugin.name));
    return !remote
      ? 'notInCatalog'
      : remoteRuleIsNewer(plugin.version, remote.version)
        ? 'updatable'
        : 'latest';
  }
  private updatableNames(): string[] {
    const catalog = this.catalogByName();
    return this.ports
      .readRules()
      .flatMap(rule =>
        this.updateStatus(rule) === 'updatable'
          ? [catalog.get(ruleNameKey(rule.name))!.name]
          : [],
      );
  }
  private run<T>(action: () => Promise<T>): Promise<T> {
    const result = this.tail.then(action);
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  private replace(rules: PluginRule[], plugin: PluginRule) {
    const index = rules.findIndex(
      row => ruleNameKey(row.name) === ruleNameKey(plugin.name),
    );
    if (index < 0) rules.push(plugin);
    else {
      if (Boolean(rules[index].scriptSource) !== Boolean(plugin.scriptSource))
        throw Error(`不同类型规则重名：${plugin.name}`);
      rules[index] = plugin;
    }
  }
  private async mutateNow(
    action: (rules: PluginRule[]) => PluginRule[],
    errorMessage: string,
  ) {
    const previous = [...this.ports.readRules()];
    try {
      const next = action([...previous]);
      this.ports.publishRules(next);
      await this.ports.persistRules(next);
    } catch (error) {
      this.ports.publishRules(previous);
      this.ports.reportError(errorMessage, error);
      throw error;
    }
  }
  updatePlugins(plugins: readonly PluginRule[]): Promise<void> {
    return this.run(() =>
      this.mutateNow(rules => {
        for (const plugin of plugins) this.replace(rules, plugin);
        return rules;
      }, 'Plugin: failed to persist imported rules'),
    );
  }
  removePlugins(names: ReadonlySet<string>): Promise<void> {
    const captured = new Set(names);
    return this.run(() =>
      this.mutateNow(
        rules => rules.filter(rule => !captured.has(rule.name)),
        'Plugin: failed to persist batch rule removal',
      ),
    );
  }
  /** Reapply an optimistic order to the latest rules without resurrecting
   * removed entries or replacing freshly downloaded content with stale data. */
  private rebaseOrder(
    current: PluginRule[],
    order: PluginRule[],
  ): PluginRule[] {
    const rank = new Map<string, number>();
    order.forEach((rule, index) => {
      const key = ruleNameKey(rule.name);
      if (!rank.has(key)) rank.set(key, index);
    });
    const moved = current
      .filter(rule => rank.has(ruleNameKey(rule.name)))
      .sort(
        (left, right) =>
          rank.get(ruleNameKey(left.name))! -
          rank.get(ruleNameKey(right.name))!,
      );
    let index = 0;
    return current.map(rule =>
      rank.has(ruleNameKey(rule.name)) ? moved[index++] : rule,
    );
  }
  onReorder(from: number, to: number): Promise<void> {
    const previous = [...this.ports.readRules()],
      next = [...previous];
    if (!Number.isInteger(from) || from < 0 || from >= next.length)
      throw RangeError('Invalid reorder index');
    const [plugin] = next.splice(from, 1);
    if (!plugin || !Number.isInteger(to) || to < 0 || to > next.length) {
      // Source removeAt runs before insert validates its destination. Keep the
      // same exceptional state; UI drag/menu callers supply valid indices.
      this.ports.publishRules(next);
      throw RangeError('Invalid reorder index');
    }
    next.splice(to, 0, plugin);
    this.ports.publishRules(next);
    const revision = ++this.reorderRevision;
    return this.run(async () => {
      const current = [...this.ports.readRules()];
      const unchanged =
        current.length === next.length &&
        current.every((rule, index) => rule === next[index]);
      const rebased = this.rebaseOrder(current, next);
      const rollback = unchanged ? previous : current;
      if (
        revision === this.reorderRevision &&
        rebased.some((rule, index) => rule !== current[index])
      )
        this.ports.publishRules(rebased);
      try {
        await this.ports.persistRules(rebased);
      } catch (error) {
        if (revision === this.reorderRevision)
          this.ports.publishRules(rollback);
        this.ports.reportError('Plugin: failed to persist rule order', error);
        throw error;
      }
    });
  }
  private async prepare(name: string, repository?: string): Promise<Attempt> {
    const installed = this.ports.readRules().find(rule => ruleNameKey(rule.name) === ruleNameKey(name));
    if (installed?.scriptSource) {
      this.ports.reportError('Plugin: catalog rule conflicts with installed script', Error(`规则重名：${name}`));
      return { result: 'failed' };
    }
    let remote: PluginRule;
    try {
      remote = repository === undefined
        ? await this.ports.loadRule(name)
        : await this.ports.loadRule(name, repository);
    } catch (error) {
      this.ports.reportError(`Plugin: failed to download rule ${name}`, error);
      return { result: 'failed' };
    }
    if (!remote.name || ruleNameKey(remote.name) !== ruleNameKey(name)) {
      this.ports.reportError(
        'Plugin: rejected mismatched rule payload',
        Error(`Downloaded rule name ${remote.name} does not match ${name}`),
      );
      return { result: 'failed' };
    }
    remote = { ...remote, name };
    try {
      if (sourceInt(remote.api) > BigInt(PLUGIN_API_LEVEL))
        return { result: 'requiresNewerClient' };
    } catch (error) {
      this.ports.reportError(
        `Plugin: invalid API level in rule ${name}`,
        error,
      );
      return { result: 'failed' };
    }
    const local = this.ports
      .readRules()
      .find(rule => ruleNameKey(rule.name) === ruleNameKey(name));
    if (local && !remoteRuleIsNewer(local.version, remote.version))
      return { result: 'notNewer' };
    if (local) {
      for (const validate of [
        validateRuleBase,
        validateRuleSearch,
        validateRuleChapter,
      ]) {
        try {
          validate(local);
        } catch {
          // An already incomplete stage should not prevent an update that may
          // repair it. Preserve other stages that were complete independently.
          continue;
        }
        try {
          validate(remote);
        } catch (error) {
          this.ports.reportError(
            `Plugin: rejected incomplete update for ${name}`,
            error,
          );
          return { result: 'failed' };
        }
      }
    }
    return { result: 'updated', plugin: remote };
  }
  tryUpdate(name: string): Promise<PluginUpdateResult> {
    const repository = this.ports.readRepository?.();
    const catalogName = this.catalogByName().get(ruleNameKey(name))?.name ?? name;
    return this.run(async () => {
      const attempt = await this.prepare(catalogName, repository);
      if (attempt.result === 'updated')
        await this.mutateNow(rules => {
          this.replace(rules, attempt.plugin!);
          return rules;
        }, `Plugin: failed to persist downloaded rule ${catalogName}`);
      return attempt.result;
    });
  }
  tryUpdateAll(ensureCatalog = true): Promise<PluginBatchUpdateResult> {
    return this.run(async () => {
      if (ensureCatalog) await this.ensureCatalog();
      else if (this.ports.readCatalog().updatedAt === null)
        throw Error('Plugin catalog has not been loaded');
      const repository = this.ports.readRepository?.();
      const names = this.updatableNames(),
        attempts = new Array<Attempt>(names.length);
      let nextIndex = 0;
      await Promise.all(
        Array.from({ length: Math.min(names.length, 4) }, async () => {
          while (nextIndex < names.length) {
            const index = nextIndex++;
            attempts[index] = await this.prepare(names[index], repository);
          }
        }),
      );
      const result: PluginBatchUpdateResult = {
        candidates: names.length,
        updated: 0,
        requiresNewerClient: 0,
        failed: 0,
        notNewer: 0,
      };
      const plugins: PluginRule[] = [];
      for (const attempt of attempts) {
        result[attempt.result]++;
        if (attempt.plugin) plugins.push(attempt.plugin);
      }
      if (plugins.length)
        await this.mutateNow(rules => {
          for (const plugin of plugins) this.replace(rules, plugin);
          return rules;
        }, 'Plugin: failed to persist batch rule update');
      return result;
    });
  }
}
