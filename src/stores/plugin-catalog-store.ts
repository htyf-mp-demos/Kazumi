import { create } from 'zustand';
import {
  fetchKazumiPluginList,
  fetchSourceCatalogRule,
  type KazumiPluginListItem,
} from '@/collector/plugins/fetch-plugin-rule';
import {
  usePluginStore,
  publishSourcePluginRules,
  persistSourcePluginRules,
} from '@/stores/plugin-store';
import { SourcePluginController } from '@/services/source-plugin-controller';
import { useSettingsStore } from '@/stores/settings-store';
import { normalizeRulesRepository } from '@/collector/plugins/rules-repository-config';
import { log } from '@/services/logger';
export {
  PLUGIN_CATALOG_MAX_AGE,
  ruleNameKey,
  remoteRuleIsNewer,
} from '@/services/source-plugin-controller';

export const usePluginCatalog = create<{
  items: KazumiPluginListItem[];
  updatedAt: number | null;
  loading: boolean;
  failed: boolean;
}>(() => ({ items: [], updatedAt: null, loading: false, failed: false }));

let repositoryRevision = 0;
const readRepository = () => useSettingsStore.getState().settings.ruleRepositoryUrl ?? '';

export const sourcePluginController = new SourcePluginController({
  readRules: () => usePluginStore.getState().installedRules,
  publishRules: publishSourcePluginRules,
  persistRules: persistSourcePluginRules,
  readCatalog: usePluginCatalog.getState,
  publishCatalog: (items, updatedAt) =>
    usePluginCatalog.setState({
      items,
      updatedAt,
      loading: false,
      failed: false,
    }),
  readRepository,
  loadCatalog: async repository => {
    usePluginCatalog.setState({ loading: true, failed: false });
    const revision = repositoryRevision;
    try {
      return repository
        ? await fetchKazumiPluginList(`${repository}index.json`)
        : await fetchKazumiPluginList();
    } catch (error) {
      if (revision === repositoryRevision && repository === readRepository())
        usePluginCatalog.setState({ loading: false, failed: true });
      throw error;
    }
  },
  loadRule: (name, repository) => fetchSourceCatalogRule(name, undefined, repository),
  reportError: (message, error) => log(`${message}: ${String(error)}`, 'error'),
});
export function ensurePluginCatalog(force = false): Promise<void> {
  return force
    ? sourcePluginController.refreshCatalog()
    : sourcePluginController.ensureCatalog();
}
export function installCatalogRule(name: string) {
  return sourcePluginController.tryUpdate(name);
}

/** Saves a validated repository and drops catalog state belonging to the previous URL. */
export function setRuleRepository(input: string): boolean {
  const next = normalizeRulesRepository(input);
  if (next === readRepository()) return false;
  repositoryRevision++;
  sourcePluginController.invalidateCatalog();
  useSettingsStore.getState().set('ruleRepositoryUrl', next);
  usePluginCatalog.setState({ items: [], updatedAt: null, loading: false, failed: false });
  return true;
}
