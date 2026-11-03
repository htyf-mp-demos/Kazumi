import { getRandomBytesAsync } from 'expo-crypto';
import { useSettingsStore } from '@/stores/settings-store';
import { storage } from '@/services/storage';
import { log } from '@/services/logger';
import {
  decodeSourceShield,
  editSourceShield,
  encodeSourceShield,
  mergeSourceShield,
  sourceShieldRules,
  validSourceShieldRule,
  type SourceShieldEntry,
  type SourceShieldState,
} from '@/utils/source-shield';

export type SourceShieldChange = 'localEdit' | 'restore';
const listeners = new Set<(change: SourceShieldChange) => void>();
let writes: Promise<unknown> = Promise.resolve();
function exclusive<T>(action: () => Promise<T>): Promise<T> {
  const job = writes.then(action, action);
  writes = job.catch(() => undefined);
  return job;
}
export function onSourceShieldChange(
  listener: (change: SourceShieldChange) => void,
) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
async function deviceId() {
  const saved = useSettingsStore.getState().settings.danmakuShieldSyncDeviceId;
  if (saved) return saved;
  // Async API has no development Math.random fallback. Source uses16 secure
  // bytes, lower-case hex; native availability is verified separately.
  const bytes = await getRandomBytesAsync(16);
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(
    '',
  );
  useSettingsStore.getState().set('danmakuShieldSyncDeviceId', id);
  return id;
}
export function getSourceShieldDeviceId() {
  return exclusive(deviceId);
}
function legacyEntries(id: string): SourceShieldEntry[] | null {
  // One-time adaptation of existing HTYF edits, whose timestamps are known.
  // Source unknown-time local rules use0 and cannot override cloud deletions.
  try {
    const saved = storage.getString('kazumi-shield-changes');
    if (!saved) return null;
    const value: unknown = JSON.parse(saved);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return null;
    const entries: SourceShieldEntry[] = [];
    for (const [rule, raw] of Object.entries(value)) {
      const r = raw as { at?: unknown; deleted?: unknown } | null;
      if (
        !validSourceShieldRule(rule) ||
        !r ||
        typeof r.deleted !== 'boolean' ||
        typeof r.at !== 'number' ||
        !Number.isSafeInteger(r.at) ||
        r.at < 0
      )
        continue;
      entries.push({
        rule,
        deviceId: id,
        updatedAt: BigInt(r.at),
        deleted: r.deleted,
      });
    }
    return entries;
  } catch {
    return null;
  }
}
async function read(): Promise<SourceShieldState> {
  const raw = useSettingsStore.getState().settings.danmakuShieldSyncState;
  if (raw) {
    try {
      return decodeSourceShield(raw);
    } catch {
      useSettingsStore.getState().set('danmakuShieldSyncCorruptState', raw);
      log(
        'Danmaku: restoring shield sync metadata from local rules',
        'warning',
      );
    }
  }
  const id = await deviceId();
  const rules = useSettingsStore.getState().settings.danmakuShield;
  const legacy = raw ? null : legacyEntries(id);
  const state = mergeSourceShield(legacy ?? []);
  for (const rule of rules)
    if (!state.has(rule))
      state.set(rule, { rule, updatedAt: 0n, deviceId: id, deleted: false });
  return state;
}
function save(state: SourceShieldState, source: SourceShieldChange) {
  const { settings, set } = useSettingsStore.getState();
  const before = new Set(settings.danmakuShield),
    wanted = new Set(sourceShieldRules(state));
  // Source commits metadata before repairing the rule projection. Retained
  // Hive keys keep their existing order; newly restored keys append.
  set('danmakuShieldSyncState', encodeSourceShield(state));
  const retained = settings.danmakuShield.filter(rule => wanted.has(rule));
  set('danmakuShield', [
    ...retained,
    ...[...wanted].filter(rule => !before.has(rule)),
  ]);
  if (
    source === 'localEdit' ||
    before.size !== wanted.size ||
    [...wanted].some(rule => !before.has(rule))
  ) {
    for (const listener of listeners) listener(source);
  }
}
export function initializeSourceShield() {
  return mergeSourceShieldState(new Map()).then(() => undefined);
}
export function mergeSourceShieldState(remote: SourceShieldState) {
  return exclusive(async () => {
    const merged = mergeSourceShield((await read()).values(), remote.values());
    save(merged, 'restore');
    return merged;
  });
}
export function setSourceShieldRule(rule: string, deleted: boolean) {
  return exclusive(async () => {
    if (!validSourceShieldRule(rule)) throw Error('Invalid shield rule');
    const state = await read();
    if ((state.get(rule)?.deleted ?? true) === deleted) {
      save(state, 'restore');
      return false;
    }
    const result = editSourceShield(
      state,
      rule,
      deleted,
      await deviceId(),
      BigInt(Date.now()),
    );
    save(result.state, 'localEdit');
    return result.changed;
  });
}
