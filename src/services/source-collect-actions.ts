import { Linking } from 'react-native';
import type { BangumiItem, CollectTypeValue } from '@/types/bangumi';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import {
  describeCollectSyncError,
  writeSourceCollectStatus,
  syncSourceCollectibles,
} from '@/services/source-collect-sync';
import { syncWebdav, pingWebdav, webdavInitialized } from '@/services/webdav';
export type CollectDeleteChoice = 'cancel' | 'openWeb' | 'abandoned';
export { describeCollectSyncError } from '@/services/source-collect-sync';
type ChangeHost = {
  toast: (message: string) => void;
  chooseDelete: (item: BangumiItem) => Promise<CollectDeleteChoice>;
  openWeb?: (url: string) => Promise<void>;
};
/** Source controller ordering: remote status must succeed before local commit;
 * uncollect uses Source's Bangumi warning, never a fabricated delete endpoint. */
export async function changeSourceCollect(
  item: BangumiItem,
  type: CollectTypeValue,
  host: ChangeHost,
): Promise<void> {
  if (type === 0) {
    if (useSettingsStore.getState().settings.bangumiSyncEnable) {
      const choice = await host.chooseDelete(item);
      if (choice === 'cancel') return;
      if (choice === 'abandoned') {
        await changeSourceCollect(item, 5, host);
        return;
      }
      useCollectStore.getState().removeCollect(item.id);
      try {
        await (host.openWeb ?? Linking.openURL)(
          `https://bangumi.tv/subject/${item.id}`,
        );
      } catch {
        host.toast('无法打开 Bangumi 网页');
      }
      return;
    }
    useCollectStore.getState().removeCollect(item.id);
    return;
  }
  const s = useSettingsStore.getState().settings;
  if (s.bangumiSyncEnable) {
    try {
      if (s.bangumiImmediateSyncToastEnable)
        host.toast('正在同步到 Bangumi...');
      const success = await writeSourceCollectStatus(item.id, type);
      if (!success) {
        host.toast('同步到 Bangumi 失败，已取消本次状态修改');
        return;
      }
      if (s.bangumiImmediateSyncToastEnable) host.toast('已同步到 Bangumi');
    } catch (error) {
      host.toast(
        `同步到 Bangumi 失败，已取消本次状态修改：${describeCollectSyncError(error)}`,
      );
      return;
    }
  }
  useCollectStore.getState().setCollectType(item, type);
}
export type CollectSyncStep = 'webDav' | 'bangumi' | 'upload';
export class CollectSyncStepError extends Error {}
export type CollectSyncPlan = { webDav: boolean; bangumi: boolean };
export function collectSyncPlan(): CollectSyncPlan {
  const s = useSettingsStore.getState().settings;
  return {
    webDav: s.webDavEnable && s.webDavEnableCollect,
    bangumi: s.bangumiSyncEnable,
  };
}
/** Source dialog boundary: Source collection Hive files and incremental changes;
 * the independent history event protocol still requires D1 implementation. */
export async function runCollectSyncStep(
  step: CollectSyncStep,
  onProgress: (message: string, current: number, total: number) => void,
): Promise<void> {
  const s = useSettingsStore.getState().settings;
  if (step === 'bangumi') {
    if (!s.bangumiSyncEnable)
      throw new CollectSyncStepError('请先开启 Bangumi 同步');
    try {
      await syncSourceCollectibles(onProgress);
    } catch (e) {
      throw new CollectSyncStepError(describeCollectSyncError(e));
    }
    return;
  }
  if (!s.webDavEnableCollect)
    throw new CollectSyncStepError('请开启 WebDAV 收藏同步');
  if (!webdavInitialized())
    throw new CollectSyncStepError('WebDAV 未连接，请检查配置');
  try {
    await pingWebdav();
  } catch {
    throw new CollectSyncStepError('WebDAV 连接失败，请检查网络或配置');
  }
  try {
    await syncWebdav({ collectOnly: true, uploadOnly: step === 'upload' });
  } catch (error) {
    throw new CollectSyncStepError(
      String(error).includes('WebDAV 连接失败')
        ? 'WebDAV 连接失败，请检查网络或配置'
        : step === 'upload'
          ? 'WebDAV 回传失败，请检查连接'
          : 'WebDAV 同步失败，请检查连接',
    );
  }
}
