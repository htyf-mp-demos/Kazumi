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
  loadCatalog: async () => {
    usePluginCatalog.setState({ loading: true, failed: false });
    try {
      return await fetchKazumiPluginList();
    } catch (error) {
      usePluginCatalog.setState({ loading: false, failed: true });
      throw error;
    }
  },
  loadRule: fetchSourceCatalogRule,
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
