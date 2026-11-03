import { startAutomaticServices } from '@/services/automatic-services';
import { useSettingsStore } from '@/stores/settings-store';
import { useSourceBangumiConnection } from '@/services/source-collect-sync';
import { useSourceToast, removeSourceToast } from '@/services/source-toast';
import { initWebdav } from '@/services/webdav';
jest.mock('@/components/DialogHost', () => ({ dialogs: { alert: jest.fn() } }));
jest.mock('@/services/webdav', () => ({
  initWebdav: jest.fn(async () => {}),
  syncWebdav: jest.fn(async () => {}),
}));
jest.mock('@/services/source-shield-repository', () => ({
  initializeSourceShield: jest.fn(async () => {}),
}));
jest.mock('@/services/source-shield-sync-service', () => ({
  startSourceShieldSyncService: () => () => {},
  syncSourceShieldsIfEnabled: jest.fn(async () => {}),
}));
const reply = (data: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => data }) as Response;
let stop: (() => void) | undefined;
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('checkPluginUpdateOnStartup', false);
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
  removeSourceToast();
  jest.mocked(initWebdav).mockReset().mockResolvedValue();
});
afterEach(async () => {
  stop?.();
  stop = undefined;
  await jest.runAllTimersAsync();
  jest.restoreAllMocks();
  jest.useRealTimers();
  removeSourceToast();
  useSettingsStore.getState().reset();
});
test('disabled startup does not validate an existing token or issue a connection notice', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'test-token');
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(reply({ username: 'source-user' }));
  stop = startAutomaticServices();
  await jest.runAllTimersAsync();
  expect(fetch).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current).toBeNull();
});
test('enabled startup validates the configured token through the actual serial account path independently of blocked WebDAV', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('webDavEnable', true);
  let release!: () => void;
  jest.mocked(initWebdav).mockReturnValue(
    new Promise<void>(done => {
      release = done;
    }),
  );
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(reply({ username: 'source-user' }));
  stop = startAutomaticServices();
  await jest.runAllTimersAsync();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe('https://api.bgm.tv/v0/me');
  expect(fetch.mock.calls[0][1]?.headers).toMatchObject({
    Authorization: 'Bearer test-token',
  });
  expect(useSourceBangumiConnection.getState()).toMatchObject({
    verifiedToken: 'test-token',
    username: 'source-user',
    isConnecting: false,
    lastError: null,
  });
  expect(useSourceToast.getState().current).toBeNull();
  release();
});
test('failed startup preserves token and enabled flag, exposes Source error and posts the exact global retry notice', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'expired-test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(reply({}, 401));
  stop = startAutomaticServices();
  await jest.runAllTimersAsync();
  expect(useSettingsStore.getState().settings).toMatchObject({
    bangumiAccessToken: 'expired-test-token',
    bangumiSyncEnable: true,
  });
  expect(useSourceBangumiConnection.getState()).toMatchObject({
    verifiedToken: null,
    isConnecting: false,
    lastError: 'Access Token 无效或已过期，请在「Bangumi 账号」中更换',
  });
  expect(useSourceToast.getState().current?.message).toBe(
    'Bangumi 暂未连接，同步设置已保留：Access Token 无效或已过期，请在「Bangumi 账号」中更换',
  );
});
test('missing token fails before network and retains the enabled preference for retry', async () => {
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(reply({}));
  stop = startAutomaticServices();
  await jest.runAllTimersAsync();
  expect(fetch).not.toHaveBeenCalled();
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(true);
  expect(useSourceToast.getState().current?.message).toBe(
    'Bangumi 暂未连接，同步设置已保留：请先连接 Bangumi 账号',
  );
});
test('disposing the app while validation is pending does not post a toast into the next app instance', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  let finish!: (value: Response) => void;
  jest.spyOn(globalThis, 'fetch').mockReturnValue(
    new Promise<Response>(done => {
      finish = done;
    }),
  );
  stop = startAutomaticServices();
  await jest.advanceTimersByTimeAsync(0);
  stop();
  finish(reply({}, 401));
  await jest.runAllTimersAsync();
  expect(useSourceToast.getState().current).toBeNull();
});
