jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/components/SourceInkRipple', () =>
  require('../test-support/material-button-ink-native-mock.cjs'),
);
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Keyboard,
  Linking,
  Text as MockText,
  View as MockView,
} from 'react-native';
import { BangumiSyncScreen } from '@/screens/BangumiSyncScreen';
import { SyncServiceScreen } from '@/screens/SyncScreen';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SyncFeedback } from '@/components/SourceSyncWidgets';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
const mockNav = {
  goBack: jest.fn(),
  navigate: jest.fn(),
  addListener: jest.fn((_event: string, _callback: unknown) => () => {}),
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useIsFocused: () => true,
  useRoute: () => ({ name: 'BangumiSync' }),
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
  SourceOutlinedField: (p: any) => <MockView testID="token-field" {...p} />,
}));
jest.mock('@/components/SettingsControls', () => ({
  SettingsSwitchTile: (p: any) => <MockView testID="sync-switch" {...p} />,
}));
jest.mock('@/components/MaterialSwitch', () => ({
  MaterialSwitch: (p: any) => <MockView {...p} />,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
let tree: Renderer.ReactTestRenderer;
const field = () => tree.root.findByType(SourceOutlinedField),
  page = () => tree.root.findAllByProps({ testID: 'page' }).at(-1)!;
function press(label: string) {
  const n = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(x => typeof x.props.onPress === 'function');
  if (!n) throw Error(label);
  n.props.onPress();
}
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(<SyncServiceScreen />);
  });
}
const response = (json: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => json }) as Response;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
  useSettingsStore.getState().reset();
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
});
test('Bangumi route uses Source page, masked token and disabled unconfigured sync; empty draft is an inline error', async () => {
  await mount();
  expect(tree.root.findAllByType(BangumiSyncScreen)).toHaveLength(1);
  expect(page().props).toMatchObject({
    title: '追番同步',
    flatHeader: true,
    contentStyle: {
      maxWidth: 760,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 32,
      gap: 20,
    },
  });
  expect(field().props).toMatchObject({
    labelText: 'Access Token',
    secret: true,
    radius: 4,
    value: '',
    enabled: true,
  });
  expect(tree.root.findByType(SettingsSwitchTile).props.disabled).toBe(true);
  const sync = tree.root
    .findAllByProps({ accessibilityLabel: '立即同步追番' })
    .find(n => typeof n.props.onPress === 'function')!;
  expect(sync.props.disabled).toBe(true);
  await Renderer.act(async () => press('验证并保存'));
  expect(field().props.errorText).toBe('请填写 Access Token');
  await Renderer.act(async () => field().props.onSuffixPress());
  expect(field().props).toMatchObject({
    secret: false,
    suffixLabel: '隐藏授权码',
  });
});
test('verification keeps draft private, prevents duplicate actions and route removal, then publishes trimmed saved identity', async () => {
  let release!: (r: Response) => void;
  const gate = new Promise<Response>(done => (release = done));
  const fetch = jest.spyOn(globalThis, 'fetch').mockReturnValue(gate),
    dismiss = jest.spyOn(Keyboard, 'dismiss');
  await mount();
  await Renderer.act(async () => field().props.onChange('  user-token  '));
  const save = tree.root
    .findAllByProps({ accessibilityLabel: '验证并保存' })
    .find(n => typeof n.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => {
    save();
    save();
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalled();
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe('');
  expect(field().props).toMatchObject({
    enabled: false,
    helperText: '正在验证…',
  });
  const event = { preventDefault: jest.fn() },
    remove = mockNav.addListener.mock.calls.find(
      x => x[0] === 'beforeRemove',
    )![1] as (value: { preventDefault: () => void }) => void;
  await Renderer.act(async () => {
    page().props.onBack();
    remove(event);
  });
  expect(mockNav.goBack).not.toHaveBeenCalled();
  expect(event.preventDefault).toHaveBeenCalled();
  await Renderer.act(async () =>
    release(response({ username: 'connected-user' })),
  );
  expect(field().props).toMatchObject({
    value: 'user-token',
    enabled: true,
    helperText: '已连接 connected-user',
    errorText: null,
  });
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe(
    'user-token',
  );
  await Renderer.act(async () => page().props.onBack());
  expect(mockNav.goBack).toHaveBeenCalledTimes(1);
});
test('failed draft leaves the validated configured account intact and browser failure stays inline', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'saved');
  useSourceBangumiConnection.setState({
    verifiedToken: 'saved',
    username: 'old-user',
  });
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(response(null, 401));
  jest.spyOn(Linking, 'openURL').mockRejectedValue(Error('browser failed'));
  await mount();
  await Renderer.act(async () => field().props.onChange('invalid-draft'));
  await Renderer.act(async () => press('验证并保存'));
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe('saved');
  expect(field().props.errorText).toBe(
    'Access Token 无效或已过期，请在「Bangumi 账号」中更换。修改未保存',
  );
  expect(useSourceBangumiConnection.getState().username).toBe('old-user');
  await Renderer.act(async () => press('获取授权码'));
  expect(field().props.errorText).toBe('无法打开浏览器，请稍后重试');
});
test('enable failure is retryable, enabling commits only after validation, and manual sync refuses unsaved draft', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'saved');
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(response(null, 403));
  await mount();
  await Renderer.act(async () =>
    tree.root.findByType(SettingsSwitchTile).props.onChange(true),
  );
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(false);
  expect(tree.root.findByType(SyncFeedback).props).toMatchObject({
    error: true,
    message: 'Bangumi 拒绝访问，请检查 Token 权限或稍后重试',
  });
  fetch.mockResolvedValue(response({ username: 'user' }));
  await Renderer.act(async () => press('重试连接'));
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(false);
  await Renderer.act(async () =>
    tree.root.findByType(SettingsSwitchTile).props.onChange(true),
  );
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(true);
  await Renderer.act(async () => field().props.onChange('unsaved'));
  const calls = fetch.mock.calls.length;
  await Renderer.act(async () => press('立即同步追番'));
  expect(fetch).toHaveBeenCalledTimes(calls);
  expect(tree.root.findByType(SyncFeedback).props.message).toBe(
    '账号信息已修改，请先验证并保存。',
  );
  await Renderer.act(async () => field().props.onChange(' saved '));
  fetch.mockImplementation(async url =>
    String(url).endsWith('/v0/me')
      ? response({ username: 'user' })
      : response({ data: [], limit: 50, total: 0 }),
  );
  await Renderer.act(async () => press('立即同步追番'));
  expect(tree.root.findByType(SyncFeedback).props).toMatchObject({
    message: '追番状态已同步',
    error: false,
    busy: false,
  });
});
test('Source preferences expose three priority choices and whole-row result hints without making requests', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  await mount();
  await Renderer.act(async () => press('同步偏好，状态冲突时：本地优先'));
  await Renderer.act(async () =>
    press('以 Bangumi 为准，用 Bangumi 状态更新本机'),
  );
  expect(useSettingsStore.getState().settings.bangumiSyncPriority).toBe(
    'remote',
  );
  await Renderer.act(async () =>
    press('同步结果提示，修改追番状态后显示同步结果'),
  );
  expect(
    useSettingsStore.getState().settings.bangumiImmediateSyncToastEnable,
  ).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});
