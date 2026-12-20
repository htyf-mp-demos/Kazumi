import React from 'react';
import Renderer from 'react-test-renderer';
import { PluginCatalog } from '@/components/PluginCatalog';
import { usePluginCatalog } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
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

import { useSettingsStore } from '@/stores/settings-store';
import { useSourceToast } from '@/services/source-toast';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const oldXhr = globalThis.XMLHttpRequest,
  oldFetch = globalThis.fetch;
const meta = {
  name: 'A',
  author: 'fixture',
  version: '2',
  lastUpdate: 0,
  useNativePlayer: true,
};
let view: Renderer.ReactTestRenderer;
const text = () => JSON.stringify(view.toJSON());
const control = (label: string) =>
  view.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
async function respond(raw: string, status = 200) {
  await Renderer.act(async () => {
    const x = instances.at(-1);
    expect(x).toBeDefined();
    x.headersArrived(status);
    x.complete(
      Array.from(new Uint8Array(require('node:buffer').Buffer.from(raw))),
    );
  });
}
afterEach(() => {
  Renderer.act(() => view?.unmount());
  globalThis.XMLHttpRequest = oldXhr;
  globalThis.fetch = oldFetch;
  useSettingsStore.getState().reset();
});
test('real rule shop mounts,loads,retains stale data on failure,retries and installs through actual transport/store/action', async () => {
  globalThis.XMLHttpRequest = FixtureXhr;
  globalThis.fetch = jest.fn();
  instances.length = 0;
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('rulesMirror', 'direct');
  usePluginStore.setState({ installedRules: [], activeRule: null });
  usePluginCatalog.setState({
    items: [],
    updatedAt: null,
    loading: false,
    failed: false,
  });
  await Renderer.act(async () => {
    view = Renderer.create(<PluginCatalog />);
  });
  expect(instances).toHaveLength(1);
  expect(control('正在加载规则列表').props.accessibilityState)
    .toMatchObject({ disabled: true, busy: true });
  await respond(JSON.stringify([null, meta]));
  expect(text()).toContain('A');
  expect(control('安装 A')).toBeDefined();
  expect(usePluginCatalog.getState().items).toHaveLength(1);
  await Renderer.act(async () => control('刷新规则列表').props.onPress());
  await respond('server failure', 503);
  expect(text()).toContain('刷新失败，正在显示上次获取的规则。');
  expect(control('安装 A')).toBeDefined();
  expect(control('刷新规则列表').props.accessibilityState.disabled).toBe(false);
  await Renderer.act(async () => control('刷新规则列表').props.onPress());
  await respond(JSON.stringify([meta]));
  expect(text()).not.toContain('刷新失败，正在显示上次获取的规则。');
  await Renderer.act(async () => {
    control('安装 A').props.onPress();
    control('安装 A').props.onPress();
  });
  expect(instances).toHaveLength(4);
  expect(text()).toContain('安装中');
  await respond('{"name":"A","version":"2","api":"9"}');
  expect(usePluginStore.getState().installedRules).toHaveLength(1);
  expect(text()).toContain('已安装');
  expect(text()).not.toContain('安装中');
  expect(useSourceToast.getState().current?.message).toBe('导入成功');
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
