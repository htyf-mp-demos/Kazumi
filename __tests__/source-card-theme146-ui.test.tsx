import React from 'react';
import Renderer from 'react-test-renderer';
import { Text as MockText } from 'react-native';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { RuleCard } from '@/components/RuleCard';
import { PluginCatalog } from '@/components/PluginCatalog';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
import { usePluginCatalog } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
jest.mock('react-native-reanimated', () =>
  require('../test-support/theme144-native-mock.cjs'),
);
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockLabel }));
function MockLabel(p: any) {
  const setting = useSettingsStore(
    s => p.sourceSystemFont ?? s.settings.useSystemFont,
  );
  return <MockText {...{ ...p, effectiveSystemFont: setting }} />;
}
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: any) => children,
}));
jest.mock('@/components/NetworkMirrorSettings', () => ({
  AccelerationPicker: () => null,
}));
jest.mock('@/components/SourceState', () => ({ SourceState: () => null }));
jest.mock('@/components/MaterialUi', () => ({
  RulePageIntro: () => null,
  MaterialMenu: () => null,
  MaterialButton: () => null,
  MaterialChip: () => null,
}));
const frames = require('../test-support/theme144-native-mock.cjs');
const rule = parsePluginRule({
  name: 'local card',
  version: '2',
  baseURL: 'https://rule.example',
});
const item = {
  name: 'catalog card',
  version: '2',
  author: 'owner',
  lastUpdate: Date.UTC(2026, 9, 20),
  antiCrawlerEnabled: true,
  useNativePlayer: true,
};
let tree: Renderer.ReactTestRenderer;
const label = (text: string) =>
  tree.root.findAllByType(MockText).find(n => n.props.children === text)!;
const font = (text: string) => label(text).props.effectiveSystemFont;
const tick = (t: number) => Renderer.act(() => frames.__tick(t));
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  expect(frames.__frames.size).toBe(0);
});
it.each(['rule', 'catalog'])(
  'explicit %s card title/subtitle/tag family follows evaluated root theme,not unapplied setting',
  async kind => {
    const store = useSettingsStore.getState();
    store.set('themeMode', 'light');
    store.set('themeColor', '#4caf50');
    store.set('useSystemFont', false);
    usePluginStore.setState({ installedRules: [], activeRule: null });
    usePluginCatalog.setState({
      items: [item],
      updatedAt: Date.now(),
      loading: false,
      failed: false,
    });
    const node =
      kind === 'rule' ? (
        <RuleCard
          rule={rule}
          selected={false}
          selecting={false}
          updatable
          searchValid
          onPress={() => {}}
          onLongPress={() => {}}
          onMenu={() => {}}
          onLayout={() => {}}
        />
      ) : (
        <PluginCatalog />
      );
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceThemeProvider>{node}</SourceThemeProvider>);
    });
    const title = kind === 'rule' ? 'local card' : 'catalog card',
      subtitle = kind === 'rule' ? 'rule.example' : '作者 · owner';
    expect(font(title)).toBe(false);
    await Renderer.act(async () =>
      useSettingsStore.getState().set('useSystemFont', true),
    );
    expect(font(title)).toBe(false);
    expect(font(subtitle)).toBe(false);
    expect(font('2')).toBe(false);
    tick(0);
    tick(99.999);
    expect(font(title)).toBe(false);
    tick(100);
    expect(font(title)).toBe(true);
    expect(font(subtitle)).toBe(true);
    expect(font('2')).toBe(true);
    if (kind === 'catalog') expect(font('安装')).toBe(false);
  },
);
it.each(['raw-input-results.json', 'raw-input-sensitive-results.json'])(
  'actual card hook retains initialization and retarget raw colors: %s',
  async fixture => {
    const { SourceThemeContext } = require('../src/theme/source-theme-context');
    const { materialPalette } = require('../src/theme/colors');
    const {
      sourceThemeTarget,
      sourceThemePalette,
    } = require('../src/theme/source-theme-motion');
    const {
      useSourceRuleCardDecorations,
    } = require('../src/hooks/useSourceRuleCardDecorations');
    const reference =
      fixture === 'raw-input-results.json'
        ? require('../test-support/source-card-theme146/raw-input-results.json')
        : require('../test-support/source-card-theme146/raw-input-sensitive-results.json');
    const base = sourceThemeTarget(
      materialPalette('#4caf50', false),
      false,
      false,
    );
    const snapshot = (color: readonly number[]) => {
      const raw = { ...base, roles: { ...base.roles, primarySoft: color } };
      return { raw, palette: sourceThemePalette(raw) };
    };
    function Probe({ palette }: any) {
      const decoration = useSourceRuleCardDecorations(false, false, palette);
      return <MockText {...decoration} testID="decoration" />;
    }
    const node = (value: any) => (
      <SourceThemeContext.Provider value={value}>
        <Probe palette={value.palette} />
      </SourceThemeContext.Provider>
    );
    const initial = snapshot(reference.from),
      next = snapshot(reference.to);
    await Renderer.act(async () => {
      tree = Renderer.create(node(initial));
    });
    await Renderer.act(async () => tree.update(node(next)));
    tick(0);
    tick(220 * reference.progress);
    expect(
      tree.root.findByProps({ testID: 'decoration' }).props.badgeStyle.sample()
        .backgroundColor,
    ).toBe(reference.palette.color);
    if (fixture.includes('sensitive')) {
      expect(reference.roundedInitialOnly.color).not.toBe(
        reference.palette.color,
      );
      expect(reference.roundedTargetOnly.color).not.toBe(
        reference.palette.color,
      );
    }
  },
);
