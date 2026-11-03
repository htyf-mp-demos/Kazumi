import { onSourceShieldChange } from '@/services/source-shield-repository';
import {
  sourceShieldSyncEnabled,
  syncSourceWebdavShield,
} from '@/services/webdav';
import { log } from '@/services/logger';

let timer: ReturnType<typeof setTimeout> | undefined;
let unsubscribe: (() => void) | undefined;
let owners = 0;
function cancelTimer() {
  if (timer) clearTimeout(timer);
  timer = undefined;
}
/** Source DanmakuShieldSyncService.sync also cancels pending local debounce. */
export async function syncSourceShields() {
  cancelTimer();
  if (!sourceShieldSyncEnabled()) return;
  await syncSourceWebdavShield();
}
export async function syncSourceShieldsIfEnabled() {
  try {
    await syncSourceShields();
  } catch (error) {
    log(
      `WebDav: automatic danmaku shield sync failed; keeping local changes: ${String(error)}`,
      'warning',
    );
  }
}
export function startSourceShieldSyncService() {
  owners++;
  unsubscribe ??= onSourceShieldChange(change => {
    if (change !== 'localEdit') return;
    cancelTimer();
    if (!sourceShieldSyncEnabled()) return;
    timer = setTimeout(() => {
      timer = undefined;
      void syncSourceShieldsIfEnabled();
    }, 500);
  });
  let live = true;
  return () => {
    if (!live) return;
    live = false;
    if (--owners === 0) {
      cancelTimer();
      unsubscribe?.();
      unsubscribe = undefined;
    }
  };
}
