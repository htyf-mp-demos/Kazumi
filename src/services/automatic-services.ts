import { useSettingsStore } from '@/stores/settings-store';
import { initWebdav, syncWebdav } from '@/services/webdav';
import { initializeSourceShield } from '@/services/source-shield-repository';
import {
  startSourceShieldSyncService,
  syncSourceShieldsIfEnabled,
} from '@/services/source-shield-sync-service';
import { log } from '@/services/logger';
import {
  describeCollectSyncError,
  pingSourceBangumi,
} from '@/services/source-collect-sync';
import { showSourceToast } from '@/services/source-toast';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { updateAllPluginsWithFeedback } from '@/services/source-plugin-actions';

/** WebDAV lifecycle and rule updates. Source Bangumi collection sync is
 * explicit, with immediate status writes owned by CollectController. */
export function startAutomaticServices(): () => void {
  let live = true;
  // InitPage starts Bangumi independently of WebDAV. A failed connection does
  // not disable the saved switch/token; the next explicit operation can retry.
  if (useSettingsStore.getState().settings.bangumiSyncEnable) {
    void pingSourceBangumi().catch(error => {
      log(
        `Bangumi: initialization failed; keeping sync enabled for retry: ${String(error)}`,
        'warning',
      );
      if (live)
        showSourceToast({
          message: `Bangumi 暂未连接，同步设置已保留：${describeCollectSyncError(error)}`,
        });
    });
  }
  const stopShield = startSourceShieldSyncService();
  void (async () => {
    try {
      await initializeSourceShield();
    } catch (error) {
      log(
        `Danmaku: failed to initialize shield sync state: ${String(error)}`,
        'error',
      );
    }
    if (!live) return;
    const initial = useSettingsStore.getState().settings;
    if (initial.webDavEnable) {
      try {
        await initWebdav();
        if (!live) return;
        await syncSourceShieldsIfEnabled();
        if (live && initial.webDavEnableHistory) {
          try {
            await syncWebdav({ scope: 'history' });
          } catch (error) {
            log(
              `WebDav: automatic watch history sync failed: ${String(error)}`,
              'warning',
            );
          }
        }
      } catch (error) {
        log(
          `WebDav: automatic initialization failed: ${String(error)}`,
          'warning',
        );
      }
    }
  })();
  void sourcePluginController
    .checkStartup(
      useSettingsStore.getState().settings.checkPluginUpdateOnStartup,
    )
    .then(count => {
      if (live && count !== 0)
        showSourceToast({
          message: `检测到 ${count} 条规则可以更新`,
          duration: 5000,
          actionLabel: '全部更新',
          onAction: () => {
            void updateAllPluginsWithFeedback(false);
          },
        });
    })
    .catch(() => undefined);
  return () => {
    live = false;
    stopShield();
  };
}
