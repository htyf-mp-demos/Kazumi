import { syncSourceCollectibles as syncBangumi } from '@/services/source-collect-sync';
import {
  mergeSourceHistory,
  emptySourceHistorySnapshot,
  sourceHistoryStateEvents,
} from '@/utils/source-history-sync';
import {
  sourceHistoryFromItem,
  sourceHistoryToItem,
} from '@/utils/source-history-model';
import { toRemoteType, fromRemoteType } from '@/services/bangumi-account';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { parseBangumiItem, type WatchHistoryItem } from '@/types/bangumi';
const bangumi = parseBangumiItem({ id: 1, name: 'A' });
const history = (
  at: number,
  episodeIndex: number,
  progressMs: number,
): WatchHistoryItem => ({
  id: 'source:1',
  bangumi,
  pluginName: 'source',
  episodeIndex,
  progressMs,
  episodeHref: 'https://example.com/1',
  episodeName: '第1集',
  roadIndex: 0,
  lastWatchTime: at,
});
afterEach(() => {
  jest.restoreAllMocks();
  useCollectStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
});
describe('sync data parity', () => {
  it('maps every collection type both ways', () => {
    for (const local of [1, 2, 3, 4, 5]) {
      expect(fromRemoteType[toRemoteType[local]]).toBe(local);
    }
  });
  it('retains Source tombstones and allows only later history edits to recreate deleted records', () => {
    const upserts = sourceHistoryStateEvents([
      sourceHistoryFromItem(history(100, 0, 1000)),
    ]);
    const deleted = {
      eventId: 'delete',
      deviceId: 'delete',
      seq: 1n,
      op: 'deleteHistory' as const,
      updatedAt: 200n,
      entityKey: 'source1::online',
      carriesWatchState: false,
    };
    const old = mergeSourceHistory(emptySourceHistorySnapshot(), [
      ...upserts,
      deleted,
    ]);
    expect(old.histories).toEqual([]);
    expect(old.deletedVersions.has('source1::online')).toBe(true);
    const fresh = mergeSourceHistory(
      old,
      sourceHistoryStateEvents([sourceHistoryFromItem(history(300, 0, 3000))]),
    );
    expect(fresh.histories).toHaveLength(1);
    expect(fresh.deletedVersions.size).toBe(0);
  });
  it('merges per-episode history and preserves a newer rewind rather than only taking max position', () => {
    const a = {
      ...history(300, 0, 1000),
      progresses: { 0: 1000, 1: 2000 },
      progressUpdatedAt: { 0: 300, 1: 100 },
    };
    const b = {
      ...history(200, 1, 5000),
      progresses: { 0: 9000, 1: 5000 },
      progressUpdatedAt: { 0: 100, 1: 200 },
    };
    const merged = sourceHistoryToItem(
      mergeSourceHistory(emptySourceHistorySnapshot(), [
        ...sourceHistoryStateEvents([sourceHistoryFromItem(a)]),
        ...sourceHistoryStateEvents([sourceHistoryFromItem(b)]),
      ]).histories[0],
    );
    expect(merged.episodeIndex).toBe(0);
    expect(merged.progresses).toEqual({ 0: 1000, 1: 5000 });
  });
  it('never sends account tokens to mirrors and retains dirty edits after failed uploads', async () => {
    useSettingsStore.getState().set('bangumiAccessToken', 'test-token');
    useSettingsStore.getState().set('bangumiSyncEnable', true);
    useCollectStore.setState({
      items: [{ bangumi, type: 1, updatedAt: 100 }],
      changes: { '1': 100 },
    });
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith('/v0/me')) {
          return {
            ok: true,
            json: async () => ({ username: 'user' }),
          } as Response;
        }
        if (init?.method === 'POST') {
          return { ok: false, status: 503 } as Response;
        }
        return {
          ok: true,
          json: async () => ({ data: [], total: 0, limit: 50 }),
        } as Response;
      });
    await expect(syncBangumi()).rejects.toThrow('上传到 Bangumi 失败');
    expect(useCollectStore.getState().changes['1']).toBe(100);
    expect(
      fetch.mock.calls.every(([url]) =>
        String(url).startsWith('https://api.bgm.tv/'),
      ),
    ).toBe(true);
  });
  it('abandons a stale sync if the account changes while collections load', async () => {
    useSettingsStore.getState().set('bangumiAccessToken', 'first');
    useSettingsStore.getState().set('bangumiSyncEnable', true);
    jest.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      if (String(input).endsWith('/v0/me')) {
        return {
          ok: true,
          json: async () => ({ username: 'first' }),
        } as Response;
      }
      useSettingsStore.getState().set('bangumiAccessToken', 'second');
      return {
        ok: true,
        json: async () => ({ data: [{ subject: { id: 2 }, type: 3 }] }),
      } as Response;
    });
    await expect(syncBangumi()).rejects.toThrow('账号已改变');
    expect(useCollectStore.getState().items).toEqual([]);
  });
});

// Aggregate Source history/shield wire and isolation flows are exercised by
// source-history-webdav and source-shield-webdav with their actual protocols.
