import React from 'react';
import Renderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import { PluginEditorScreen } from '@/screens/PluginEditorScreen';
import { createEmptyPluginRule, type PluginRule } from '@/collector/models/plugin-rule';
import { usePluginStore } from '@/stores/plugin-store';
import { storage } from '@/services/storage';
const mockNavigate = jest.fn(),
  mockBack = jest.fn();
const mockRule = {
  ...createEmptyPluginRule(),
  name: 'Editor fixture',
  searchURL: 'https://xpath.test/?q=@keyword',
  searchList: '//li',
};
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockBack }),
  useRoute: () => ({ params: { rule: mockRule } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({
  AppIcon: () => null,
  settingsBackIcon: 'back',
}));
jest.mock('@/components/MaterialSwitch', () => ({
  MaterialSwitch: () => null,
}));
jest.mock('@/components/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/MaterialUi', () => ({
  MaterialButton: ({ label, onPress, disabled, busy }: any) => {
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable
        accessibilityLabel={label}
        disabled={disabled || busy}
        onPress={onPress}
      >
        <Text>{label}</Text>
      </Pressable>
    );
  },
}));
let view: Renderer.ReactTestRenderer;
const press = async (label: string) => {
  await Renderer.act(async () => {
    const target = view.root.findAll(
      n =>
        n.props.accessibilityLabel === label &&
        typeof n.props.onPress === 'function',
    )[0];
    if (!target)
      throw Error(
        `Missing ${label}: ${view.root
          .findAll(n => n.props.accessibilityLabel)
          .map(n => n.props.accessibilityLabel)
          .join(', ')}`,
      );
    target.props.onPress();
  });
};
const input = async (label: string, value: string) => {
  await Renderer.act(async () => {
    view.root
      .findAllByType(TextInput)
      .find(n => n.props.accessibilityLabel === label)!
      .props.onChangeText(value);
  });
};
beforeEach(() => {
  mockNavigate.mockClear();
  mockBack.mockClear();
  usePluginStore.setState({ installedRules: [mockRule], activeRule: mockRule });
});
afterEach(() => {
  Renderer.act(() => view?.unmount());
  jest.restoreAllMocks();
});
it('tests an unsaved API draft, retains XPath and API fields across modes/sections, and reports errors inline', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(<PluginEditorScreen />);
  });
  await press('搜索');
  await press('API');
  await input('搜索请求地址（URL）', 'https://api.test/@keyword');
  await input('搜索请求头（JSON）', '[]');
  await press('测试');
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(
    view.root.findAll(n => n.props.accessibilityRole === 'alert').length,
  ).toBeGreaterThan(0);
  expect(
    view.root.findAll(
      n => n.props.children === 'FormatException: 搜索请求头 必须是 JSON 对象',
    ).length,
  ).toBeGreaterThan(0);
  await input('搜索请求头（JSON）', '{}');
  await press('基本');
  await input('规则名称', 'New draft');
  await press('选集');
  await press('搜索');
  expect(
    view.root
      .findAllByType(TextInput)
      .find(n => n.props.accessibilityLabel === '搜索请求地址（URL）')!.props
      .value,
  ).toBe('https://api.test/@keyword');
  await press('XPath');
  expect(
    view.root
      .findAllByType(TextInput)
      .find(n => n.props.accessibilityLabel === '搜索地址（URL）')!.props.value,
  ).toBe(mockRule.searchURL);
  await press('API');
  await press('测试');
  expect(mockNavigate).toHaveBeenCalledWith('PluginTest', {
    rule: expect.objectContaining({
      name: 'New draft',
      searchMode: 'api',
      searchApiConfig: expect.objectContaining({
        request: expect.objectContaining({ url: 'https://api.test/@keyword' }),
      }),
    }),
  });
  expect(usePluginStore.getState().installedRules).toEqual([mockRule]);
  expect(mockBack).not.toHaveBeenCalled();
});
it('keeps the edited name and installed list on disk failure, then saves the retained draft before returning', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(<PluginEditorScreen />);
  });
  await input('规则名称', 'Renamed draft');
  const set = jest.spyOn(storage, 'set').mockImplementation(() => {
    throw Error('disk full');
  });
  await press('保存');
  expect(mockBack).not.toHaveBeenCalled();
  expect(usePluginStore.getState().installedRules).toEqual([mockRule]);
  expect(
    view.root
      .findAllByType(TextInput)
      .find(n => n.props.accessibilityLabel === '规则名称')!.props.value,
  ).toBe('Renamed draft');
  set.mockRestore();
  await press('保存');
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'Editor fixture',
    'Renamed draft',
  ]);
});

it('tests and saves a script draft without treating its source as XPath fields', async () => {
  const rule: PluginRule = mockRule;
  rule.scriptSource = { format:'drpy3', code:'export default {}', sourceUrl:'https://rules.example/source.js' };
  try {
    usePluginStore.setState({ installedRules:[rule], activeRule:rule });
    await Renderer.act(async () => { view = Renderer.create(<PluginEditorScreen />); });
    await input('脚本内容', 'export default { title:"新内容" };');
    await press('测试');
    expect(mockNavigate).toHaveBeenCalledWith('PluginTest', {
      rule:expect.objectContaining({ scriptSource:{ format:'drpy3', code:'export default { title:"新内容" };', sourceUrl:'https://rules.example/source.js' } }),
    });
    expect(usePluginStore.getState().installedRules[0].scriptSource?.code).toBe('export default {}');
    await press('保存');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(usePluginStore.getState().installedRules[0].scriptSource?.code).toBe('export default { title:"新内容" };');
    expect(usePluginStore.getState().installedRules[0].scriptSource?.sourceUrl).toBe('https://rules.example/source.js');
  } finally { delete rule.scriptSource; }
});

it('retains an unsaved script draft when storage fails and rejects an empty script', async () => {
  const rule: PluginRule = mockRule;
  rule.scriptSource = { format:'drpy3', code:'original source' };
  try {
    usePluginStore.setState({ installedRules:[rule], activeRule:rule });
    await Renderer.act(async () => { view = Renderer.create(<PluginEditorScreen />); });
    await input('脚本内容', '  ');
    await press('保存');
    expect(mockBack).not.toHaveBeenCalled();
    expect(view.root.findAll(n => n.props.accessibilityRole === 'alert').length).toBeGreaterThan(0);
    await input('脚本内容', 'updated source');
    const set = jest.spyOn(storage, 'set').mockImplementation(() => { throw Error('disk'); });
    await press('保存');
    expect(mockBack).not.toHaveBeenCalled();
    expect(usePluginStore.getState().installedRules[0].scriptSource?.code).toBe('original source');
    expect(view.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === '脚本内容')?.props.value).toBe('updated source');
    set.mockRestore();
    await press('保存');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(usePluginStore.getState().installedRules[0].scriptSource?.code).toBe('updated source');
  } finally { delete rule.scriptSource; }
});

jest.mock('react-native-reanimated', () => require('../test-support/image-field-native-mock.cjs'));
