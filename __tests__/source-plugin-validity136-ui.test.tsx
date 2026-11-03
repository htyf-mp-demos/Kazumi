import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView, Text as MockText, Pressable as MockPressable, StyleSheet } from 'react-native';
import { PluginManageScreen } from '@/screens/PluginManageScreen';
import { RuleCard } from '@/components/RuleCard';
import { SourceSearchSession } from '@/services/source-search';
import { sourcePluginValidity } from '@/services/source-plugin-validity';
import { usePluginStore } from '@/stores/plugin-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { colors } from '@/theme/colors';
import Clipboard from '@react-native-clipboard/clipboard';
import { showRuleAddDialog, showRuleImportDialog } from '@/components/SourceRuleDialogs';
const mockNav = { navigate: jest.fn(), addListener: () => () => {} };
jest.mock('react-native-reanimated', () =>
  require('../test-support/rule-card138-native-mock.cjs'),
);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  NavigationContext: require('react').createContext(null),
  NavigationRouteContext: require('react').createContext(null),
}));
jest.mock('@/components/SourceRuleDialogs', () => ({
  showRuleAddDialog: jest.fn(),
  showRuleImportDialog: jest.fn(),
  showRuleShareDialog: jest.fn(),
  confirmRuleDeletion: jest.fn(),
}));
jest.mock('@/stores/plugin-catalog-store', () => ({
  sourcePluginController: { updateStatus: () => 'latest' },
  ensurePluginCatalog: async () => {},
}));
jest.mock('@/components/Ui', () => ({
  Page: (p: any) => <MockView>{p.children}</MockView>,
}));
jest.mock('@/components/MaterialUi', () => ({
  MaterialButton: (p: any) => <MockPressable accessibilityLabel={p.label} onPress={p.onPress} />,
  MaterialChip: () => null,
  MaterialMenu: () => null,
  RulePageIntro: (p: any) => <MockView>{p.children}</MockView>,
}));
jest.mock('@/components/HeaderAction', () => ({ HeaderAction: () => null }));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  usePluginStore.setState({ installedRules: [] });
});
const rule = (name: string) => ({
  ...createEmptyPluginRule(),
  name,
  baseUrl: 'https://example.test:8443',
  version: '1',
});
async function renderManager(names: string[]) {
  usePluginStore.setState({ installedRules: names.map(rule) });
  await Renderer.act(async () => {
    tree = Renderer.create(<PluginManageScreen />);
  });
  return tree!;
}
const texts = () =>
  tree!.root
    .findAllByType(MockText)
    .filter(n => typeof n.props.children === 'string');
it('opens clipboard rule import with the native clipboard content', async () => {
  jest.mocked(showRuleAddDialog).mockResolvedValueOnce('clipboard');
  jest.mocked(Clipboard.getString).mockResolvedValueOnce('kazumi://example');
  await renderManager([]);
  await Renderer.act(async () => {
    tree!.root.findByProps({ accessibilityLabel: '添加规则' }).props.onPress();
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
  expect(Clipboard.getString).toHaveBeenCalled();
  expect(showRuleImportDialog).toHaveBeenCalledWith('kazumi://example');
});
it('falls back to an empty editor when native clipboard reading fails', async () => {
  jest.mocked(showRuleAddDialog).mockResolvedValueOnce('clipboard');
  jest.mocked(Clipboard.getString).mockRejectedValueOnce(Error('clipboard unavailable'));
  await renderManager([]);
  await Renderer.act(async () => {
    tree!.root.findByProps({ accessibilityLabel: '添加规则' }).props.onPress();
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
  expect(showRuleImportDialog).toHaveBeenCalledWith('');
});
it('does not open rule import if its page closes while the clipboard is being read', async () => {
  let finish!: (value: string) => void;
  jest.mocked(showRuleAddDialog).mockResolvedValueOnce('clipboard');
  jest.mocked(Clipboard.getString).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await renderManager([]);
  await Renderer.act(async () => {
    tree!.root.findByProps({ accessibilityLabel: '添加规则' }).props.onPress();
    for (let i = 0; i < 4; i++) await Promise.resolve();
  });
  await Renderer.act(async () => { tree!.unmount(); tree = undefined; });
  await Renderer.act(async () => { finish('kazumi://late'); await Promise.resolve(); });
  expect(showRuleImportDialog).not.toHaveBeenCalled();
});
it('connects successful source searching to the real management RuleCard search-valid tag', async () => {
  const name = 'valid136-network';
  const session = new SourceSearchSession(
    async () => ({ pluginName: name, data: [{ name: 'a', src: '/a' }] }),
    () => {},
  );
  await session.query(rule(name), 'keyword');
  await renderManager([name, 'never-searched136']);
  const cards = tree!.root.findAllByType(RuleCard);
  expect(cards.map(c => c.props.searchValid)).toEqual([true, false]);
  expect(texts().filter(n => n.props.children === '搜索通过')).toHaveLength(1);
  session.dispose();
});
it('connects harvested success and preserves the tag across later source failure', async () => {
  const name = 'valid136-harvest';
  const session = new SourceSearchSession(
    async () => {
      throw Error('failed');
    },
    () => {},
  );
  expect(
    session.applyHarvested(rule(name), 'keyword', {
      pluginName: name,
      data: [{ name: 'a', src: '/a' }],
    }),
  ).toBe(true);
  await session.query(rule(name), 'retry');
  await renderManager([name]);
  expect(tree!.root.findByType(RuleCard).props.searchValid).toBe(true);
  session.dispose();
});
it('uses exact names and keeps success across remove/reinstall during this app session', async () => {
  const name = 'valid136-exact';
  sourcePluginValidity.markSearchValid(name);
  await renderManager([name, name.toUpperCase(), ' ' + name]);
  expect(
    tree!.root.findAllByType(RuleCard).map(c => c.props.searchValid),
  ).toEqual([true, false, false]);
  await Renderer.act(async () =>
    usePluginStore.setState({ installedRules: [] }),
  );
  await Renderer.act(async () =>
    usePluginStore.setState({ installedRules: [rule(name)] }),
  );
  expect(tree!.root.findByType(RuleCard).props.searchValid).toBe(true);
});
const cardProps = {
  selected: false,
  selecting: false,
  updatable: true,
  searchValid: true,
  onPress: () => {},
  onLongPress: () => {},
  onMenu: () => {},
  onLayout: () => {},
};
it('renders ordered Source tag colors/roles, including a version text equal to the success label', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <RuleCard
        {...cardProps}
        rule={{ ...rule('tags136'), version: '搜索通过' }}
      />,
    );
  });
  const tags = texts().filter(n => n.props.variant === 'labelSmall');
  expect(tags.map(n => n.props.children)).toEqual([
    '搜索通过',
    '可更新',
    '搜索通过',
  ]);
  expect(tags.map(n => StyleSheet.flatten(n.props.style).color)).toEqual([
    colors.textSecondary,
    colors.onSecondaryContainer,
    colors.onTertiaryContainer,
  ]);
  expect(
    tags.map(n => StyleSheet.flatten(n.parent!.props.style).backgroundColor),
  ).toEqual([
    colors.surfaceHighest,
    colors.secondaryContainer,
    colors.tertiaryContainer,
  ]);
});
it('uses Source title/subtitle roles and excludes a URI port from the subtitle', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<RuleCard {...cardProps} rule={rule('host136')} />);
  });
  expect(
    texts().find(n => n.props.variant === 'bodySmall')?.props.children,
  ).toBe('example.test');
  expect(texts().find(n => n.props.children === 'host136')?.props.variant).toBe(
    'titleMedium',
  );
});
it('keeps the inner Material clip and icon immediate while decoration animates, retaining tap and long press', async () => {
  const onPress = jest.fn(),
    onLongPress = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <RuleCard
        {...cardProps}
        rule={rule('motion138')}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
    );
  });
  await Renderer.act(async () =>
    tree!.update(
      <RuleCard
        {...cardProps}
        selected
        rule={rule('motion138')}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
    ),
  );
  const button = tree!.root.findAll(
    n => n.props.accessibilityLabel === 'motion138' && n.props.onPress,
  )[0];
  expect(button.parent!.props.style).toEqual({
    borderRadius: 18,
    overflow: 'hidden',
  });
  const decorated = tree!.root.findAll(
    n => Array.isArray(n.props.style) && n.props.style[0]?.borderWidth === 2,
  );
  expect(decorated.length).toBeGreaterThan(0);
  expect(decorated[0].props.style[0].overflow).toBeUndefined();
  const icon = tree!.root.findAll(
    n => n.props.name === 'check' && n.props.size === 24,
  )[0];
  expect(icon.props.color).toBe(colors.onSecondaryContainer);
  Renderer.act(() => {
    button.props.onPress();
    button.props.onLongPress();
  });
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onLongPress).toHaveBeenCalledTimes(1);
});
