import { sourcePluginNameKey } from '@/content/source-plugin-lowercase';
import { validateRule } from '@/services/rules';
import { storage } from '@/services/storage';
import {
  sourcePluginPersistence,
  encodeSourcePluginState,
} from '@/services/source-plugin-persistence';
import { create, type StoreApi } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  buildKazumiRuleUrl,
  fetchPluginRuleFromUrl,
  type PluginRule,
} from '@/collector';

type PluginState = {
  activeRule: PluginRule | null;
  installedRules: PluginRule[];
  loading: boolean;
  error: string | null;
  setActiveRule: (rule: PluginRule | null) => void;
  saveRule: (rule: PluginRule, previousName?: string) => void;
  saveEditorRule: (rule: PluginRule) => void;
  loadRuleFromUrl: (url: string) => Promise<PluginRule>;
  loadRuleByName: (name: string) => Promise<PluginRule>;
  removeRule: (name: string) => void;
  moveRule: (from: number, to: number) => void;
};

let publishSourceState: StoreApi<PluginState>['setState'];
const persistedPluginState = persist<
  PluginState,
  [],
  [],
  Pick<PluginState, 'activeRule' | 'installedRules'>
>(
  (set, get) => ({
    activeRule: null,
    installedRules: [],
    loading: false,
    error: null,
    setActiveRule: rule => set({ activeRule: rule }),
    // Flutter editor updates by the resulting name, including on rename.
    // Commit storage before exposing the mutation so a failed write retains
    // the current list and the editor can keep its unsaved draft.
    saveEditorRule: rule => {
      let committed = false;
      try {
        set(state => {
          const key = rule.name.toLowerCase();
          const installedRules = [...state.installedRules];
          const index = installedRules.findIndex(
            item => item.name.toLowerCase() === key,
          );
          if (index < 0) installedRules.push(rule);
          else installedRules[index] = rule;
          const activeRule =
            state.activeRule?.name.toLowerCase() === key
              ? rule
              : state.activeRule;
          const next = { installedRules, activeRule };
          storage.set(
            'kazumi-plugins',
            encodeSourcePluginState({ state: next, version: 0 }),
          );
          committed = true;
          return next;
        });
      } catch (error) {
        if (!committed) throw error;
      }
    },
    saveRule: (rule, previousName) => {
      validateRule(rule);
      const oldName = (previousName ?? rule.name).trim();
      set(state => {
        const index = state.installedRules.findIndex(item =>
          [oldName, rule.name].some(
            name =>
              item.name.trim().toLowerCase() === name.trim().toLowerCase(),
          ),
        );
        const filtered = state.installedRules.filter(
          item =>
            ![oldName, rule.name].some(
              name =>
                item.name.trim().toLowerCase() === name.trim().toLowerCase(),
            ),
        );
        filtered.splice(
          index < 0 ? filtered.length : Math.min(index, filtered.length),
          0,
          rule,
        );
        const wasActive = Boolean(
          state.activeRule &&
          [oldName, rule.name].some(
            name =>
              state.activeRule?.name.trim().toLowerCase() ===
              name.trim().toLowerCase(),
          ),
        );
        return {
          installedRules: filtered,
          activeRule: wasActive ? rule : state.activeRule,
        };
      });
    },
    loadRuleFromUrl: async url => {
      set({ loading: true, error: null });
      try {
        const rule = await fetchPluginRuleFromUrl(url);
        validateRule(rule);
        set(state => {
          const index = state.installedRules.findIndex(
            item =>
              item.name.trim().toLowerCase() === rule.name.trim().toLowerCase(),
          );
          const others = state.installedRules.filter(
            item =>
              item.name.trim().toLowerCase() !== rule.name.trim().toLowerCase(),
          );
          others.splice(
            index < 0 ? others.length : Math.min(index, others.length),
            0,
            rule,
          );
          return {
            activeRule:
              !state.activeRule ||
              state.activeRule.name.trim().toLowerCase() ===
                rule.name.trim().toLowerCase()
                ? rule
                : state.activeRule,
            installedRules: others,
            loading: false,
          };
        });
        return rule;
      } catch (error) {
        const message = String(error);
        set({ loading: false, error: message });
        throw error;
      }
    },
    loadRuleByName: async name => {
      const url = buildKazumiRuleUrl(name);
      if (!url) {
        throw new Error('规则名无效');
      }
      return get().loadRuleFromUrl(url);
    },
    removeRule: name => {
      set(state => ({
        installedRules: state.installedRules.filter(item => item.name !== name),
        activeRule: state.activeRule?.name === name ? null : state.activeRule,
      }));
    },
    moveRule: (from, to) =>
      set(state => {
        const rules = [...state.installedRules];
        if (
          from < 0 ||
          from >= rules.length ||
          to < 0 ||
          to >= rules.length ||
          from === to
        )
          return state;
        const [rule] = rules.splice(from, 1);
        rules.splice(to, 0, rule);
        return { installedRules: rules };
      }),
  }),
  {
    name: 'kazumi-plugins',
    storage: sourcePluginPersistence,
    partialize: state => ({
      activeRule: state.activeRule,
      installedRules: state.installedRules,
    }),
  },
);

export const usePluginStore = create<PluginState>()((set, get, api) => {
  // Source controller publishes optimistic state and rolls it back separately
  // from its queued file write. Bypass persist middleware for that projection.
  publishSourceState = set;
  return persistedPluginState(set, get, api);
});

export function publishSourcePluginRules(installedRules: PluginRule[]): void {
  publishSourceState({ installedRules });
}
export function persistSourcePluginRules(installedRules: PluginRule[]): void {
  const previous = usePluginStore.getState().activeRule;
  const activeRule = previous
    ? (installedRules.find(
        rule =>
          sourcePluginNameKey(rule.name) === sourcePluginNameKey(previous.name),
      ) ?? null)
    : null;
  storage.set(
    'kazumi-plugins',
    encodeSourcePluginState({
      state: { installedRules, activeRule },
      version: 0,
    }),
  );
  publishSourceState({ activeRule });
}
