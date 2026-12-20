import React from 'react';
import Renderer from 'react-test-renderer';
import { PluginCatalog } from '@/components/PluginCatalog';
import { usePluginCatalog } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { fetchKazumiPluginList } from '@/collector/plugins/fetch-plugin-rule';
import { updatePluginWithFeedback } from '@/services/source-plugin-actions';
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('@/services/source-plugin-actions', () => ({
  updatePluginWithFeedback: jest.fn(),
}));
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('@/collector/plugins/fetch-plugin-rule', () => ({
  ...jest.requireActual('@/collector/plugins/fetch-plugin-rule'),
  fetchKazumiPluginList: jest.fn(),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: ({ children }: any) => children,
}));
jest.mock('@/components/NetworkMirrorSettings', () => ({
  AccelerationPicker: () => null,
}));
jest.mock('@/components/SourceState', () => ({
  SourceState: ({ title }: any) => {
    const { Text } = require('react-native');
    return <Text>{title}</Text>;
  },
}));
jest.mock('@/components/MaterialUi', () => ({
  RulePageIntro: () => null,
  MaterialMenu: () => null,
  MaterialButton: ({ label, onPress, disabled }: any) => {
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable
        accessibilityLabel={label}
        onPress={onPress}
        disabled={disabled}
      >
        <Text>{label}</Text>
      </Pressable>
    );
  },
  MaterialChip: ({ label, onPress }: any) => {
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable accessibilityLabel={label} onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    );
  },
}));
const item = {
  name: 'A',
  author: 'fixture',
  version: '1',
  lastUpdate: 0,
  useNativePlayer: true,
  antiCrawlerEnabled: false,
};
const trees: Renderer.ReactTestRenderer[] = [];
async function mount() {
  let view!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    view = Renderer.create(<PluginCatalog />);
  });
  trees.push(view);
  return view;
}
const text = (v: Renderer.ReactTestRenderer) => JSON.stringify(v.toJSON());
beforeEach(() => {
  jest.clearAllMocks();
  usePluginStore.setState({ installedRules: [], activeRule: null });
  usePluginCatalog.setState({
    items: [],
    updatedAt: Date.now(),
    loading: false,
    failed: false,
  });
});
afterEach(() => {
  Renderer.act(() => {
    trees.splice(0).forEach(t => t.unmount());
  });
});
it('fresh empty catalog initializes the page independently of another load/failure and makes no request', async () => {
  usePluginCatalog.setState({ loading: true, failed: true });
  const view = await mount();
  expect(text(view)).toContain('仓库暂无规则');
  expect(text(view)).not.toContain('无法访问规则仓库');
  expect(fetchKazumiPluginList).not.toHaveBeenCalled();
  expect(
    view.root.findAll(
      n =>
        n.props.accessibilityLabel === '刷新规则列表' &&
        n.props.accessibilityState?.disabled === false,
    ).length,
  ).toBeGreaterThan(0);
});
it('keeps actual action/store wiring, duplicate-install guard and immediate inner Material clip', async () => {
  usePluginCatalog.setState({ items: [item] });
  let finish!: () => void;
  jest.mocked(updatePluginWithFeedback).mockImplementationOnce(
    () =>
      new Promise<Awaited<ReturnType<typeof updatePluginWithFeedback>>>(
        resolve => {
          finish = () => resolve('updated');
        },
      ),
  );
  const view = await mount();
  const action = view.root.findAll(
    n =>
      n.props.accessibilityLabel === '安装 A' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => {
    action.props.onPress();
    action.props.onPress();
  });
  expect(updatePluginWithFeedback).toHaveBeenCalledTimes(1);
  expect(updatePluginWithFeedback).toHaveBeenCalledWith('A', true);
  expect(text(view)).toContain('安装中');
  expect(
    view.root.findAll(
      n =>
        n.props.accessibilityLabel === '安装中 A' && n.props.disabled === true,
    ).length,
  ).toBeGreaterThan(0);
  expect(
    view.root.findAll(
      n =>
        n.props.style?.borderRadius === 26 &&
        n.props.style?.overflow === 'hidden',
    ).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => finish());
  expect(text(view)).not.toContain('安装中');
});
it('refresh failures and loading belong to the requesting page while cached catalog data remains shared', async () => {
  usePluginCatalog.setState({ items: [item] });
  const first = await mount(),
    second = await mount();
  let reject!: (e: Error) => void;
  jest.mocked(fetchKazumiPluginList).mockImplementationOnce(
    () =>
      new Promise((_resolve, r) => {
        reject = r;
      }),
  );
  await Renderer.act(async () => {
    first.root
      .findAll(
        n =>
          n.props.accessibilityLabel === '刷新规则列表' &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress();
  });
  const refreshState = (v: Renderer.ReactTestRenderer, label: string) =>
    v.root.findAll(
      n =>
        n.props.accessibilityLabel === label &&
        n.props.accessibilityState,
    )[0].props.accessibilityState;
  expect(refreshState(first, '正在加载规则列表')).toMatchObject({ disabled: true, busy: true });
  expect(refreshState(second, '刷新规则列表').disabled).toBe(false);
  await Renderer.act(async () => {
    reject(Error('offline'));
  });
  expect(text(first)).toContain('刷新失败，正在显示上次获取的规则。');
  expect(text(second)).not.toContain('刷新失败，正在显示上次获取的规则。');
  expect(usePluginCatalog.getState().items).toEqual([item]);
});
