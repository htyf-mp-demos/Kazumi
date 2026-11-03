import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import { SourcePickerScreen } from '@/screens/SourcePickerScreen';
import { SourceSearchGroupView } from '@/components/SourceSearchGroupView';
import { SourceCaptchaFlow } from '@/services/source-captcha-flow';
import { usePluginStore } from '@/stores/plugin-store';
import { parseBangumiItem } from '@/types/bangumi';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { showSourceMessage } from '@/services/source-toast';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { storage } from '@/services/storage';
const mockEngine = { search: jest.fn(), tryParseHarvestedSearch: jest.fn() },
  mockGetEngine = () => mockEngine;
const mockNav = {
  push: jest.fn(),
  isFocused: () => true,
  goBack: jest.fn(),
  getState: () => ({ index: 0, routes: [] }),
  setParams: jest.fn(),
};
const mockRule = { ...createEmptyPluginRule(), name: 'fixture' },
  mockBangumi = parseBangumiItem({ id: 42, nameCn: '名称' });
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useIsFocused: () => true,
  useRoute: () => ({ params: { bangumi: mockBangumi } }),
}));
jest.mock('@/collector', () => ({
  useCollector: () => ({ getRuleEngine: mockGetEngine }),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetModalProvider: (p: any) => p.children,
  BottomSheetScrollView: require('react-native').ScrollView,
}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/SourcePickerSheet', () => ({
  SourcePickerSheet: (p: any) => <MockView>{p.children}</MockView>,
}));
jest.mock('@/components/SourceSearchGroupView', () => ({
  SourceSearchGroupView: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SourceAliasDialogs', () => ({
  SourceAliasDialog: () => null,
  SourceKeywordDialog: () => null,
}));
jest.mock('@/components/SourceGroupMenu', () => ({ SourceMenu: () => null }));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
jest.mock('@/services/source-captcha-flow', () => ({
  SourceCaptchaFlow: jest.fn().mockImplementation(() => ({
    start: jest.fn(),
    showSuccess: jest.fn(),
    dispose: jest.fn(),
  })),
}));
let tree: Renderer.ReactTestRenderer | undefined;
const response = {
  pluginName: 'fixture',
  data: [
    { name: 'found', src: '/found' },
    { name: 'duplicate', src: '/found' },
  ],
};
beforeEach(() => {
  jest.clearAllMocks();
  mockEngine.search.mockRejectedValue(
    Object.assign(Error('captcha'), { name: 'CaptchaRequiredError' }),
  );
  usePluginStore.setState({ installedRules: [mockRule] });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  usePluginStore.setState({ installedRules: [] });
});
async function setup() {
  await Renderer.act(async () => {
    tree = Renderer.create(<SourcePickerScreen />);
  });
  const constructor = jest.mocked(SourceCaptchaFlow).mock,
    options = constructor.calls[0][0],
    instance = constructor.results[0].value;
  return {
    options,
    instance,
    group: () => tree!.root.findByType(SourceSearchGroupView).props,
  };
}
it('starts a root captcha flow instead of pushing a full-page manual WebView', async () => {
  const t = await setup();
  await Renderer.act(async () => t.group().onVerify());
  expect(t.instance.start).toHaveBeenCalledWith(mockRule, '名称');
  expect(mockNav.push).not.toHaveBeenCalled();
});
it('shows the verification action when log storage fails during a real challenge response', async () => {
  const plugin = {
    ...mockRule,
    baseUrl: 'https://fixture.test',
    searchURL: 'https://fixture.test/search?q=@keyword',
    antiCrawlerConfig: { ...mockRule.antiCrawlerConfig, enabled: true },
  };
  usePluginStore.setState({ installedRules: [plugin] });
  const oldXhr = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = undefined as never;
  const write = jest.spyOn(storage, 'set').mockImplementation(() => { throw Error('storage unavailable'); });
  const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false, status: 403, headers: new Headers({ 'cf-mitigated': 'challenge' }),
    text: async () => '',
  } as Response);
  const engine = new RuleEngine();
  mockEngine.search.mockImplementation((rule, keyword, signal) => engine.search(rule, keyword, signal));
  try {
    const t = await setup();
    expect(t.group().group.status).toBe('captcha');
    await Renderer.act(async () => t.group().onVerify());
    expect(t.instance.start).toHaveBeenCalledWith(plugin, '名称');
  } finally {
    request.mockRestore();
    write.mockRestore();
    globalThis.XMLHttpRequest = oldXhr;
  }
});
it('applies parsed harvested results immediately, deduplicates Source group URLs and emits Source success toast', async () => {
  const t = await setup();
  mockEngine.tryParseHarvestedSearch.mockReturnValue(response);
  await Renderer.act(async () => t.options.verified(mockRule, '<ready/>'));
  expect(t.group().group).toMatchObject({
    status: 'success',
    response: { data: [{ name: 'found', src: '/found' }] },
  });
  expect(mockEngine.search).toHaveBeenCalledTimes(1);
  expect(t.instance.showSuccess).not.toHaveBeenCalled();
  expect(showSourceMessage).toHaveBeenCalledWith('验证成功');
});
it('waits for Source completion choice before retrying nonparseable HTML and retries cancellation separately', async () => {
  const t = await setup();
  mockEngine.tryParseHarvestedSearch.mockReturnValue(null);
  await Renderer.act(async () => t.options.verified(mockRule, 'not results'));
  expect(mockEngine.search).toHaveBeenCalledTimes(1);
  expect(t.instance.showSuccess).toHaveBeenCalledWith(
    'fixture',
    expect.any(Function),
  );
  await Renderer.act(async () => t.instance.showSuccess.mock.calls[0][1]());
  expect(mockEngine.search).toHaveBeenCalledTimes(2);
  await Renderer.act(async () => t.options.cancelled(mockRule));
  expect(mockEngine.search).toHaveBeenCalledTimes(3);
});
it('disposes the flow with its source owner and ignores late verified/cancelled callbacks', async () => {
  const t = await setup();
  await Renderer.act(async () => tree!.unmount());
  tree = undefined;
  t.options.verified(mockRule, '<late/>');
  t.options.cancelled(mockRule);
  expect(t.instance.dispose).toHaveBeenCalledTimes(1);
  expect(mockEngine.search).toHaveBeenCalledTimes(1);
});
it('parses harvested HTML with the current registered rule and skips removed rules', async () => {
  const t = await setup();
  const updated = { ...mockRule, searchList: '//updated' };
  await Renderer.act(async () =>
    usePluginStore.setState({ installedRules: [updated] }),
  );
  mockEngine.tryParseHarvestedSearch.mockReturnValue(response);
  await Renderer.act(async () => t.options.verified(mockRule, '<current/>'));
  expect(mockEngine.tryParseHarvestedSearch).toHaveBeenCalledWith(
    updated,
    '<current/>',
  );
  mockEngine.tryParseHarvestedSearch.mockClear();
  await Renderer.act(async () =>
    usePluginStore.setState({ installedRules: [] }),
  );
  await Renderer.act(async () => t.options.verified(mockRule, '<removed/>'));
  expect(mockEngine.tryParseHarvestedSearch).not.toHaveBeenCalled();
  expect(t.instance.showSuccess).toHaveBeenCalledWith(
    mockRule.name,
    expect.any(Function),
  );
});
