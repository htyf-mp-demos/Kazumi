import { startAutomaticServices } from '@/services/automatic-services';
import {
  startSourceShieldSyncService,
  syncSourceShields,
} from '@/services/source-shield-sync-service';
import {
  setSourceShieldRule,
  mergeSourceShieldState,
} from '@/services/source-shield-repository';
import {
  initWebdav,
  syncWebdav,
  syncSourceWebdavShield,
} from '@/services/webdav';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { useHistoryStore } from '@/stores/history-store';
import { storage } from '@/services/storage';
jest.mock('@/components/DialogHost', () => ({ dialogs: { alert: jest.fn() } }));
jest.mock('@/services/webdav', () => ({
  initWebdav: jest.fn(async () => {}),
  syncWebdav: jest.fn(async () => {}),
  syncSourceWebdavShield: jest.fn(async () => {}),
  sourceShieldSyncEnabled: () => {
    const s = require('@/stores/settings-store').useSettingsStore.getState()
      .settings;
    return s.webDavEnable && s.webDavEnableDanmakuShield;
  },
}));
let stops: (() => void)[];
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  stops = [];
  storage.remove('kazumi-shield-changes');
  useSettingsStore.getState().reset();
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      checkPluginUpdateOnStartup: false,
      webDavURL: 'https://lifecycle108.example',
      webDavEnable: true,
      webDavEnableHistory: true,
      webDavEnableCollect: true,
      webDavEnableDanmakuShield: true,
      danmakuShieldSyncDeviceId: 'local',
    },
  });
  jest.mocked(initWebdav).mockResolvedValue();
  jest.mocked(syncWebdav).mockResolvedValue();
  jest.mocked(syncSourceWebdavShield).mockResolvedValue();
});
afterEach(() => {
  for (const stop of stops) stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('startup initializes WebDAV even with master/no content, then shields before history, never collections', async () => {
  const order: string[] = [];
  jest.mocked(initWebdav).mockImplementation(async () => {
    order.push('init');
  });
  jest.mocked(syncSourceWebdavShield).mockImplementation(async () => {
    order.push('shield');
  });
  jest.mocked(syncWebdav).mockImplementation(async () => {
    order.push('history');
  });
  stops.push(startAutomaticServices());
  await jest.advanceTimersByTimeAsync(0);
  expect(order).toEqual(['init', 'shield', 'history']);
  expect(syncWebdav).toHaveBeenCalledWith({ scope: 'history' });
  useCollectStore.setState({ items: [], changes: { local: 1 } });
  useHistoryStore.setState({ items: [], changes: { local: 1 } });
  await jest.advanceTimersByTimeAsync(15000);
  expect(order).toEqual(['init', 'shield', 'history']);
  stops.pop()!();
  jest.clearAllMocks();
  useSettingsStore.getState().set('webDavEnableHistory', false);
  useSettingsStore.getState().set('webDavEnableCollect', false);
  useSettingsStore.getState().set('webDavEnableDanmakuShield', false);
  stops.push(startAutomaticServices());
  await jest.advanceTimersByTimeAsync(0);
  expect(initWebdav).toHaveBeenCalledTimes(1);
  expect(syncSourceWebdavShield).not.toHaveBeenCalled();
  expect(syncWebdav).not.toHaveBeenCalled();
});
test('startup init failure skips both domains; shield failure keeps local rules and still attempts history', async () => {
  jest.mocked(initWebdav).mockRejectedValue(Error('no connection'));
  stops.push(startAutomaticServices());
  await jest.advanceTimersByTimeAsync(0);
  expect(syncSourceWebdavShield).not.toHaveBeenCalled();
  expect(syncWebdav).not.toHaveBeenCalled();
  stops.pop()!();
  jest.mocked(initWebdav).mockResolvedValue();
  jest.mocked(syncSourceWebdavShield).mockRejectedValue(Error('shield failed'));
  stops.push(startAutomaticServices());
  await jest.advanceTimersByTimeAsync(0);
  expect(syncWebdav).toHaveBeenCalledWith({ scope: 'history' });
  expect(useSettingsStore.getState().settings.webDavEnable).toBe(true);
});
test('only local edits schedule500ms, bursts restart the clock, restore does not create an upload loop', async () => {
  stops.push(startSourceShieldSyncService());
  await setSourceShieldRule('first', false);
  await jest.advanceTimersByTimeAsync(499);
  expect(syncSourceWebdavShield).not.toHaveBeenCalled();
  await setSourceShieldRule('second', false);
  await jest.advanceTimersByTimeAsync(499);
  expect(syncSourceWebdavShield).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(syncSourceWebdavShield).toHaveBeenCalledTimes(1);
  await mergeSourceShieldState(
    new Map([
      [
        'remote',
        { rule: 'remote', updatedAt: 10n, deviceId: 'remote', deleted: false },
      ],
    ]),
  );
  await jest.advanceTimersByTimeAsync(1000);
  expect(syncSourceWebdavShield).toHaveBeenCalledTimes(1);
});
test('manual sync cancels pending debounce, disabled callback is a no-op, and disposal cancels local timers', async () => {
  const stop = startSourceShieldSyncService();
  stops.push(stop);
  await setSourceShieldRule('one', false);
  await syncSourceShields();
  await jest.advanceTimersByTimeAsync(500);
  expect(syncSourceWebdavShield).toHaveBeenCalledTimes(1);
  await setSourceShieldRule('two', false);
  useSettingsStore.getState().set('webDavEnableDanmakuShield', false);
  await jest.advanceTimersByTimeAsync(500);
  expect(syncSourceWebdavShield).toHaveBeenCalledTimes(1);
  useSettingsStore.getState().set('webDavEnableDanmakuShield', true);
  await setSourceShieldRule('three', false);
  stop();
  await jest.advanceTimersByTimeAsync(500);
  expect(syncSourceWebdavShield).toHaveBeenCalledTimes(1);
});
