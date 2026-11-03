import { getRandomBytesAsync } from 'expo-crypto';
import {
  getSourceShieldDeviceId,
  initializeSourceShield,
  onSourceShieldChange,
  setSourceShieldRule,
} from '@/services/source-shield-repository';
import { decodeSourceShield } from '@/utils/source-shield';
import { useSettingsStore } from '@/stores/settings-store';
import { storage } from '@/services/storage';
beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
  storage.remove('kazumi-shield-changes');
});
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
  storage.remove('kazumi-shield-changes');
});
test('one secure16byte device ID persists across queued callers; native failure never uses Math.random', async () => {
  const [a, b] = await Promise.all([
    getSourceShieldDeviceId(),
    getSourceShieldDeviceId(),
  ]);
  expect(a).toMatch(/^[0-9a-f]{32}$/);
  expect(b).toBe(a);
  expect(getRandomBytesAsync).toHaveBeenCalledTimes(1);
  expect(getRandomBytesAsync).toHaveBeenCalledWith(16);
  useSettingsStore.getState().reset();
  jest
    .mocked(getRandomBytesAsync)
    .mockRejectedValueOnce(Error('Crypto unavailable'));
  await expect(setSourceShieldRule('new', false)).rejects.toThrow(
    'Crypto unavailable',
  );
  expect(useSettingsStore.getState().settings).toMatchObject({
    danmakuShield: [],
    danmakuShieldSyncDeviceId: '',
    danmakuShieldSyncState: '',
  });
  await expect(getSourceShieldDeviceId()).resolves.toMatch(/^[0-9a-f]{32}$/);
});
test('adapts existing HTYF known edits/tombstones once, with unknown local rules at zero', async () => {
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      danmakuShield: ['old', 'unknown'],
      danmakuShieldSyncDeviceId: 'local',
    },
  });
  storage.set(
    'kazumi-shield-changes',
    JSON.stringify({
      old: { at: 50, deleted: false },
      removed: { at: 60, deleted: true },
    }),
  );
  await initializeSourceShield();
  let state = decodeSourceShield(
    useSettingsStore.getState().settings.danmakuShieldSyncState,
  );
  expect(state.get('old')?.updatedAt).toBe(50n);
  expect(state.get('unknown')?.updatedAt).toBe(0n);
  expect(state.get('removed')?.deleted).toBe(true);
  storage.set(
    'kazumi-shield-changes',
    JSON.stringify({ old: { at: 9000, deleted: true } }),
  );
  await initializeSourceShield();
  state = decodeSourceShield(
    useSettingsStore.getState().settings.danmakuShieldSyncState,
  );
  expect(state.get('old')?.updatedAt).toBe(50n);
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'old',
    'unknown',
  ]);
});
test('metadata-first commit lets initialization repair an interrupted projection without claiming a local edit event', async () => {
  useSettingsStore.getState().set('danmakuShieldSyncDeviceId', 'local');
  const original = useSettingsStore.getState().set;
  let blocked = true;
  const events: string[] = [],
    off = onSourceShieldChange(e => events.push(e));
  jest
    .spyOn(useSettingsStore.getState(), 'set')
    .mockImplementation((key, value) => {
      if (key === 'danmakuShield' && blocked) throw Error('projection failed');
      return original(key, value);
    });
  try {
    await expect(setSourceShieldRule('saved-first', false)).rejects.toThrow(
      'projection failed',
    );
    expect(
      decodeSourceShield(
        useSettingsStore.getState().settings.danmakuShieldSyncState,
      ).has('saved-first'),
    ).toBe(true);
    expect(useSettingsStore.getState().settings.danmakuShield).toEqual([]);
    expect(events).toEqual([]);
    blocked = false;
    await initializeSourceShield();
    expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
      'saved-first',
    ]);
    expect(events).toEqual(['restore']);
  } finally {
    off();
  }
});
