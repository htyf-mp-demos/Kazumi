jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/components/SourceInkRipple', () =>
  require('../test-support/material-button-ink-native-mock.cjs'),
);
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  Keyboard,
  Text as MockText,
  View as MockView,
} from 'react-native';
import {
  SyncScreen,
  SyncServiceScreen,
  SyncServiceCard,
} from '@/screens/SyncScreen';
import { WebdavServerScreen } from '@/screens/WebdavServerScreen';
import { WebdavSyncScreen } from '@/screens/WebdavSyncScreen';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SourceStateAction } from '@/components/SourceStateAction';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { SyncFeedback } from '@/components/SourceSyncWidgets';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { storage } from '@/services/storage';
import {
  sourceHistoryJournal,
  sourceHistoryKeys,
} from '@/services/source-history-journal';
import { historyFiles } from '../test-support/history-file-system';
jest.mock(
  '@dr.pogodin/react-native-fs',
  () => require('../test-support/history-file-system').historyNativeFs,
);
let mockRoute = 'WebdavServer',
  mockFocused = true;
const mockNav = {
  goBack: jest.fn(),
  navigate: jest.fn(),
  addListener: jest.fn((_event: string, _callback: unknown) => () => {}),
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ name: mockRoute }),
  useIsFocused: () => mockFocused,
}));
jest.mock('@/components/Ui', () => ({
  Page: (p: any) => (
    <MockView testID="page" {...p}>
      {p.children}
    </MockView>
  ),
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/FlutterLinearProgress', () => ({
  FlutterLinearProgress: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SourceOutlinedField', () => ({
  SourceOutlinedField: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/SettingsControls', () => ({
  SettingsSwitchTile: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/MaterialSwitch', () => ({
  MaterialSwitch: (p: any) => <MockView {...p} />,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
let tree: Renderer.ReactTestRenderer | null = null;
const settings = () => useSettingsStore.getState().settings;
const field = (id: string) =>
  tree!.root
    .findAllByType(SourceOutlinedField)
    .find(n => n.props.fieldId === id)!;
const toggle = (title: string) =>
  tree!.root
    .findAllByType(SettingsSwitchTile)
    .find(n => n.props.title === title)!;
const action = (label: string) =>
  tree!.root
    .findAllByType(SourceStateAction)
    .find(n => n.props.label === label)!;
const page = () => tree!.root.findAllByProps({ testID: 'page' }).at(-1)!;
const feedback = () => tree!.root.findByType(SyncFeedback);
function response(status = 200, text = '') {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as Response;
}
async function mount(element = <SyncServiceScreen />) {
  await Renderer.act(async () => {
    tree = Renderer.create(element);
  });
}
beforeEach(async () => {
  await sourceHistoryJournal.settleWrites();
  historyFiles.clear();
  for (const key of [
    ...Object.values(sourceHistoryKeys),
    'kazumi-history-source-migration',
  ])
    storage.remove(key);
  mockRoute = 'WebdavServer';
  mockFocused = true;
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('server route preserves Source form labels, keyboard chain, mask and inline URL validation without requests', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  await mount();
  expect(tree!.root.findAllByType(WebdavServerScreen)).toHaveLength(1);
  expect(page().props).toMatchObject({
    title: '同步服务器',
    flatHeader: true,
    contentStyle: { maxWidth: 680, gap: 20 },
  });
  expect(field('webdav-url').props).toMatchObject({
    labelText: '服务器地址',
    hintText: 'https://example.com/dav/',
    keyboardType: 'url',
    returnKeyType: 'next',
    radius: 4,
    errorMaxLines: 3,
  });
  expect(field('webdav-username').props.suffixLabel).toBeUndefined();
  expect(field('webdav-password').props).toMatchObject({
    labelText: '密码或应用授权码',
    secret: true,
    suffixLabel: '显示密码',
  });
  await Renderer.act(async () => action('保存并测试').props.onPress());
  expect(field('webdav-url').props.errorText).toBe(
    '请输入完整的 http:// 或 https:// 地址',
  );
  await Renderer.act(async () =>
    field('webdav-url').props.onChange('https://dav.example/root'),
  );
  // Source default Form autovalidation is disabled: an existing error remains until submit.
  expect(field('webdav-url').props.errorText).toBe(
    '请输入完整的 http:// 或 https:// 地址',
  );
  await Renderer.act(async () =>
    field('webdav-password').props.onSuffixPress(),
  );
  expect(field('webdav-password').props).toMatchObject({
    secret: false,
    suffixLabel: '隐藏密码',
  });
  expect(fetch).not.toHaveBeenCalled();
});
test('save persists trimmed URL/user and verbatim password before OPTIONS, blocks duplicates/back, stays on page after success', async () => {
  let release!: (r: Response) => void;
  const wait = new Promise<Response>(done => (release = done));
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      init?.method === 'OPTIONS' ? wait : response(201),
    );
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  await mount();
  await Renderer.act(async () => {
    field('webdav-url').props.onChange('\u0085https://dav.example/\u0085');
    field('webdav-username').props.onChange(' user ');
    field('webdav-password').props.onChange(' pass ');
  });
  const save = action('保存并测试').props.onPress;
  await Renderer.act(async () => {
    save();
    save();
  });
  expect(settings()).toMatchObject({
    webDavURL: 'https://dav.example/',
    webDavUsername: 'user',
    webDavPassword: ' pass ',
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalled();
  expect(field('webdav-url').props.enabled).toBe(false);
  expect(feedback().props).toMatchObject({
    message: '正在测试连接…',
    busy: true,
    error: false,
  });
  const remove = mockNav.addListener.mock.calls.find(
      x => x[0] === 'beforeRemove',
    )![1] as (e: any) => void,
    event = { preventDefault: jest.fn() };
  await Renderer.act(async () => {
    page().props.onBack();
    remove(event);
  });
  expect(mockNav.goBack).not.toHaveBeenCalled();
  expect(event.preventDefault).toHaveBeenCalled();
  await Renderer.act(async () => release(response()));
  expect(fetch.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
    ['https://dav.example/', 'OPTIONS'],
    ['https://dav.example/kazumiSync/', 'MKCOL'],
  ]);
  expect(feedback().props).toMatchObject({
    message: '连接成功，配置已保存',
    busy: false,
    error: false,
  });
  expect(mockNav.goBack).not.toHaveBeenCalled();
  const back = tree!.root
    .findAllByProps({ accessibilityLabel: '返回同步设置' })
    .find(n => typeof n.props.onPress === 'function')!;
  await Renderer.act(async () => back.props.onPress());
  expect(mockNav.goBack).toHaveBeenCalledTimes(1);
});
test('failed connection retains saved configuration, disables all domains, retries and clears feedback on edits', async () => {
  useSettingsStore.setState({
    settings: {
      ...settings(),
      webDavEnable: true,
      webDavEnableHistory: true,
      webDavEnableCollect: true,
      webDavEnableDanmakuShield: true,
    },
  });
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(response(401));
  await mount();
  await Renderer.act(async () =>
    field('webdav-url').props.onChange('https://failure107.example'),
  );
  await Renderer.act(async () => action('保存并测试').props.onPress());
  expect(settings()).toMatchObject({
    webDavURL: 'https://failure107.example',
    webDavEnable: false,
    webDavEnableHistory: false,
    webDavEnableCollect: false,
    webDavEnableDanmakuShield: false,
  });
  expect(feedback().props).toMatchObject({
    message: '连接失败，同步已关闭。请检查服务器地址、账号和密码后重试。',
    error: true,
    busy: false,
  });
  await Renderer.act(async () =>
    field('webdav-username').props.onChange('retry-user'),
  );
  expect(tree!.root.findAllByType(SyncFeedback)).toHaveLength(0);
  fetch.mockImplementation(async (_url, init) =>
    response(init?.method === 'MKCOL' ? 405 : 200),
  );
  await Renderer.act(async () => action('保存并测试').props.onPress());
  expect(feedback().props.message).toBe('连接成功，配置已保存');
  expect(settings().webDavEnable).toBe(false);
});
test('WebDAV content is gated by configuration/master and disabling master clears every content switch', async () => {
  mockRoute = 'WebdavSync';
  await mount();
  expect(tree!.root.findAllByType(WebdavSyncScreen)).toHaveLength(1);
  for (const title of ['启用 WebDAV', '观看记录', '收藏', '弹幕屏蔽词'])
    expect(toggle(title).props.disabled).toBe(true);
  await Renderer.act(async () => {
    useSettingsStore.setState({
      settings: {
        ...settings(),
        webDavURL: 'https://gating107.example',
        webDavEnable: true,
        webDavEnableHistory: true,
        webDavEnableCollect: true,
        webDavEnableDanmakuShield: true,
      },
    });
  });
  await Renderer.act(async () => toggle('启用 WebDAV').props.onChange(false));
  expect(settings()).toMatchObject({
    webDavEnable: false,
    webDavEnableHistory: false,
    webDavEnableCollect: false,
    webDavEnableDanmakuShield: false,
  });
  expect(tree!.root.findAllByType(SyncFeedback)).toHaveLength(0);
});
test('manual history is independent of automatic-history flag; shield enable synchronizes only shields and failures remain retryable', async () => {
  mockRoute = 'WebdavSync';
  useSettingsStore.setState({
    settings: {
      ...settings(),
      webDavURL: 'https://scope107.example',
      webDavEnable: true,
      webDavEnableHistory: false,
      webDavEnableCollect: true,
    },
  });
  const puts: any[] = [];
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) => {
      if (init?.method === 'PROPFIND')
        return response(207, '<d:multistatus xmlns:d="DAV:"/>');
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)));
        return response(201);
      }
      return response(
        init?.method === 'MKCOL' || init?.method === 'MOVE' ? 201 : 200,
      );
    });
  await mount();
  expect(action('立即同步观看记录').props.disabled).toBe(false);
  await Renderer.act(async () => action('立即同步观看记录').props.onPress());
  expect(feedback().props.message).toBe('观看记录已同步');
  expect(puts).toHaveLength(1);
  expect(puts[0]).toMatchObject({
    schemaVersion: 1,
    histories: [],
  });
  expect(puts[0].collections).toBeUndefined();
  expect(puts[0].shields).toBeUndefined();
  expect(settings().webDavEnableHistory).toBe(false);
  await Renderer.act(async () => toggle('弹幕屏蔽词').props.onChange(true));
  expect(puts).toHaveLength(2);
  expect(feedback().props.message).toBe('弹幕屏蔽词已同步');
  expect(puts[1]).toMatchObject({
    version: 1,
    entries: [],
  });
  fetch.mockResolvedValue(response(503));
  await Renderer.act(async () => action('立即同步弹幕屏蔽词').props.onPress());
  expect(feedback().props).toMatchObject({
    message: '未能完成，请检查网络或服务器配置后重试。',
    error: true,
    busy: false,
  });
  expect(action('立即同步弹幕屏蔽词').props.disabled).toBe(false);
  expect(settings().webDavEnableDanmakuShield).toBe(true);
});
test('home cards track all Source status priorities, responsive threshold and large-text stacking', async () => {
  await mount(<SyncScreen />);
  const cards = () => tree!.root.findAllByType(SyncServiceCard);
  expect(cards().map(n => n.props.status)).toEqual([
    'unconnected',
    'unconfigured',
  ]);
  await Renderer.act(async () => {
    useSettingsStore.setState({
      settings: {
        ...settings(),
        bangumiAccessToken: ' token ',
        bangumiSyncEnable: true,
        webDavURL: 'https://dav.example',
        webDavEnable: true,
        webDavEnableHistory: false,
        webDavEnableCollect: false,
        webDavEnableDanmakuShield: false,
      },
    });
  });
  expect(cards().map(n => n.props.status)).toEqual([
    'enabled',
    'contentRequired',
  ]);
  await Renderer.act(async () =>
    useSourceBangumiConnection.setState({
      lastError: 'error',
      isConnecting: true,
    }),
  );
  expect(cards()[0].props.status).toBe('connecting');
  await Renderer.act(async () =>
    useSourceBangumiConnection.setState({ isConnecting: false }),
  );
  expect(cards()[0].props.status).toBe('connectionError');
  const layout = () =>
    tree!.root.findAllByProps({ testID: 'sync-service-cards' }).at(-1)!;
  await Renderer.act(async () =>
    layout().props.onLayout({ nativeEvent: { layout: { width: 679.9 } } }),
  );
  expect(layout().props.style.flexDirection).toBe('column');
  await Renderer.act(async () =>
    layout().props.onLayout({ nativeEvent: { layout: { width: 680 } } }),
  );
  expect(layout().props.style.flexDirection).toBe('row');
  await Renderer.act(async () =>
    Dimensions.set({
      window: { width: 900, height: 900, scale: 3, fontScale: 1.376 },
      screen: { width: 900, height: 900, scale: 3, fontScale: 1.376 },
    }),
  );
  expect(layout().props.style.flexDirection).toBe('column');
  await Renderer.act(async () => cards()[1].props.onPress());
  expect(mockNav.navigate).toHaveBeenCalledWith('WebdavSync');
});
