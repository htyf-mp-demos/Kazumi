import { usePluginStore } from '@/stores/plugin-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { storage } from '@/services/storage';
const rule = (name: string, version = '1') => ({
  ...createEmptyPluginRule(),
  name,
  version,
  baseUrl: 'https://example.com',
  searchURL: 'https://example.com/?q=@keyword',
  searchList: '//li',
  searchName: '//a',
  searchResult: '//a',
  chapterRoads: '//ul',
  chapterResult: '//a',
});
beforeEach(() =>
  usePluginStore.setState({ installedRules: [], activeRule: null }),
);
it('appends new rules, preserves search priority when importing replacements, and updates the active identity', () => {
  const store = usePluginStore.getState();
  store.saveRule(rule('A'));
  store.saveRule(rule('B'));
  store.saveRule(rule('C'));
  store.setActiveRule(usePluginStore.getState().installedRules[1]);
  store.saveRule(rule('b', '2'));
  expect(
    usePluginStore.getState().installedRules.map(r => `${r.name}:${r.version}`),
  ).toEqual(['A:1', 'b:2', 'C:1']);
  expect(usePluginStore.getState().activeRule?.version).toBe('2');
});
it('persists the reordered priority and retains the currently selected playback rule', () => {
  const store = usePluginStore.getState();
  ['A', 'B', 'C'].forEach(name => store.saveRule(rule(name)));
  store.setActiveRule(usePluginStore.getState().installedRules[1]);
  store.moveRule(0, 2);
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'B',
    'C',
    'A',
  ]);
  expect(usePluginStore.getState().activeRule?.name).toBe('B');
  expect(
    JSON.parse(storage.getString('kazumi-plugins')!).state.installedRules.map(
      (r: { name: string }) => r.name,
    ),
  ).toEqual(['B', 'C', 'A']);
});
