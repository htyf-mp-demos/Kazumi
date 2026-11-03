import { storage } from '@/services/storage';
import { useSettingsStore } from '@/stores/settings-store';
export type ShieldChanges = Record<string, { at: number; deleted: boolean }>;
/** Read-only adapter for older isolated HTYF snapshot fields. Source shield
 * edits/sync use source-shield-repository and the per-device Source protocol. */
export function readShieldChanges(): ShieldChanges {
  try {
    const raw = storage.getString('kazumi-shield-changes');
    if (raw) {
      return JSON.parse(raw);
    }
    const at = Number(storage.getString('kazumi-shield-updated') ?? 0);
    return Object.fromEntries(
      useSettingsStore
        .getState()
        .settings.danmakuShield.map(word => [word, { at, deleted: false }]),
    );
  } catch {
    return {};
  }
}
