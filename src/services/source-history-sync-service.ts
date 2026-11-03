import * as FS from '@dr.pogodin/react-native-fs';
import {
  encodeBase64Bytes as fromByteArray,
  decodeBase64Bytes as toByteArray,
} from '@/utils/base64';
import { storage } from '@/services/storage';
import { log } from '@/services/logger';
import { useHistoryStore } from '@/stores/history-store';
import { normalizeHistoryState } from '@/utils/history';
import {
  sourceHistoryFromItem,
  sourceHistoryToItem,
} from '@/utils/source-history-model';
import { decodeSourceHistoryHive } from '@/utils/source-history-hive';
import {
  decodeSourceHistorySnapshot,
  emptySourceHistorySnapshot,
  encodeSourceHistorySnapshot,
  mergeSourceHistory,
  sourceHistoryKey,
  sourceHistoryNow,
  sourceHistorySnapshotFromHistories,
  sourceHistoryStateEvents,
  type SourceHistory,
  type SourceHistorySnapshot,
} from '@/utils/source-history-sync';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import {
  sourceHistoryCheckpointBytes,
  sourceHistoryFiles,
  sourceHistoryJournal,
  sourceHistoryKeys,
  sourceHistoryRoot,
} from '@/services/source-history-journal';
import type { sourceDavClient } from '@/services/source-webdav-client';

const root = '/kazumiSync',
  historyRoot = root + '/history',
  changesRoot = historyRoot + '/changes',
  snapshotPath = historyRoot + '/snapshot.json';
const migrationKey = 'kazumi-history-source-migration';
let runSequence = 0;
type Dav = ReturnType<typeof sourceDavClient>;
const utf8 = (bytes: Uint8Array) =>
  new SourceHistoryUtf8Decoder().convert(bytes, true);
async function localHistories() {
  await sourceHistoryJournal.settleWrites();
  return useHistoryStore.getState().items.map(sourceHistoryFromItem);
}
function apply(histories: SourceHistory[]) {
  const state = useHistoryStore.getState(),
    previous = new Map(
      state.items.map(item => [
        sourceHistoryKey(sourceHistoryFromItem(item)),
        item,
      ]),
    );
  const next = {
    items: histories.map(h =>
      sourceHistoryToItem(h, previous.get(sourceHistoryKey(h)), true),
    ),
    changes: state.changes,
  };
  // Commit the durable record before publishing it to readers, without
  // generating another local event from a remote restore.
  storage.set('kazumi-history', JSON.stringify({ state: next, version: 1 }));
  try {
    useHistoryStore.setState(next);
  } catch (error) {
    log(
      `HistorySync: state notification after durable commit failed: ${String(error)}`,
      'warning',
    );
  }
}
async function migrateOldHtyfDeletions() {
  if (storage.getString(migrationKey) === '1') return;
  await sourceHistoryJournal.settleWrites();
  const state = useHistoryStore.getState(),
    normalized = normalizeHistoryState(state.items, state.changes),
    current = new Set(normalized.items.map(row => row.id));
  const pending = Object.entries(normalized.changes).filter(
    ([key, at]) =>
      !current.has(key) &&
      Number.isFinite(at) &&
      /^(.*):(-?\d+)::(online|offline)$/.test(key),
  );
  if (pending.length) {
    const device = await sourceHistoryJournal.getDeviceId();
    for (const [key, at] of pending) {
      const match = /^(.*):(-?\d+)::(online|offline)$/.exec(key)!;
      const seq = await sourceHistoryJournal.nextSequence();
      await sourceHistoryJournal.appendEvents([
        {
          eventId: `${device}:${seq}`,
          deviceId: device,
          seq,
          op: 'deleteHistory',
          entityKey: `${match[1]}${match[2]}::${match[3]}`,
          updatedAt: BigInt(Math.trunc(at)),
          carriesWatchState: false,
        },
      ]);
    }
  }
  storage.set(migrationKey, '1');
}
async function createRunDirectory() {
  await sourceHistoryFiles.mkdir(sourceHistoryRoot);
  const stale = Date.now() - 24 * 60 * 60 * 1000;
  for (const item of await sourceHistoryFiles.list(sourceHistoryRoot)) {
    if (
      !item.directory ||
      !item.name.startsWith('history-sync-run-') ||
      !Number.isFinite(item.modified) ||
      item.modified > stale
    )
      continue;
    try {
      await sourceHistoryFiles.remove(item.path);
    } catch (e) {
      log(
        `WebDav: failed to remove stale history sync directory ${item.name}: ${String(e)}`,
        'warning',
      );
    }
  }
  const path = `${sourceHistoryRoot}/history-sync-run-${sourceHistoryNow() * 1000n}-${runSequence++}`;
  await sourceHistoryFiles.mkdir(path);
  return path;
}
async function quarantine(dav: Dav, path: string, target: string) {
  try {
    await dav.rename(path, target, false);
  } catch (e) {
    log(
      `WebDav: failed to quarantine invalid history file ${path}: ${String(e)}`,
      'warning',
    );
  }
}
const empty = (s: SourceHistorySnapshot) =>
  !s.histories.length &&
  !s.itemVersions.size &&
  !s.progressVersions.size &&
  !s.deletedVersions.size &&
  s.clearVersion == null;
async function importLegacy(dav: Dav, same: () => void) {
  if (!(await dav.list(root)).some(f => f.name === 'histories.tmp'))
    return false;
  let bytes: Uint8Array;
  try {
    bytes = await dav.readBytes(root + '/histories.tmp');
  } catch (e) {
    log(
      `WebDav: failed to download legacy history backup, skipping import: ${String(e)}`,
      'warning',
    );
    return false;
  }
  try {
    const remote = decodeSourceHistoryHive(bytes),
      local = new Map(
        (await localHistories()).map(h => [sourceHistoryKey(h), h]),
      );
    for (const h of remote) {
      h.entryKind = h.entryKind === 'offline' ? 'offline' : 'online';
      const key = sourceHistoryKey(h),
        old = local.get(key);
      if (!old || old.lastWatchTime < h.lastWatchTime) local.set(key, h);
    }
    same();
    apply([...local.values()]);
    return true;
  } catch (e) {
    log(
      `WebDav: invalid legacy history backup, skipping import: ${String(e)}`,
      'warning',
    );
    await quarantine(
      dav,
      root + '/histories.tmp',
      `${root}/histories.invalid.${sourceHistoryNow()}.tmp`,
    );
    return false;
  }
}
/** Source history snapshot + per-device JSONL protocol. Remote files merge
 * atomically; local interrupted lines are salvaged; publication precedes log
 * retirement and a final current-local reconciliation protects network edits. */
export async function performSourceHistorySync(dav: Dav, same: () => void) {
  await sourceHistoryFiles.mkdir(sourceHistoryRoot);
  for (const path of [root, historyRoot, changesRoot])
    await dav.ensureDirectory(path);
  await migrateOldHtyfDeletions();
  const device = await sourceHistoryJournal.getDeviceId(),
    run = await createRunDirectory();
  try {
    let remote = emptySourceHistorySnapshot(),
      repair = false,
      ownOversized = false;
    const entries = await dav.list(historyRoot);
    if (entries.some(f => f.name === 'snapshot.json')) {
      // Network errors abort; only a downloaded but invalid snapshot repairs.
      const bytes = await dav.readBytes(snapshotPath);
      try {
        remote = decodeSourceHistorySnapshot(utf8(bytes));
      } catch (e) {
        repair = true;
        log(
          `WebDav: invalid history snapshot, rebuilding from event logs: ${String(e)}`,
          'warning',
        );
      }
    }
    const files: { name: string; path: string }[] = [];
    for (const file of await dav.list(changesRoot)) {
      if (!file.name.endsWith('.jsonl') || file.size === 0n) continue;
      const bytes = await dav.readBytes(changesRoot + '/' + file.name),
        path = `${run}/remote-events-${files.length}.jsonl`;
      await FS.writeFile(path, fromByteArray(bytes), 'base64');
      if (
        file.name === device + '.jsonl' &&
        bytes.length > sourceHistoryCheckpointBytes
      )
        ownOversized = true;
      files.push({ name: file.name, path });
    }
    let imported = false;
    if (empty(remote) && !files.length) {
      imported = await importLegacy(dav, same);
      if (imported)
        remote = sourceHistorySnapshotFromHistories(await localHistories());
    }
    const batch = await sourceHistoryJournal.prepareLocalLogs(
      run,
      storage.getString(sourceHistoryKeys.initialized) !== 'true' ||
        repair ||
        ownOversized ||
        imported,
    );
    for (const file of files) {
      try {
        remote = await sourceHistoryJournal.mergeFiles(remote, [file.path], []);
      } catch (e) {
        log(
          `WebDav: invalid remote history event log ${file.name}, skipping: ${String(e)}`,
          'warning',
        );
        await quarantine(
          dav,
          changesRoot + '/' + file.name,
          `${changesRoot}/${file.name}.invalid.${sourceHistoryNow()}`,
        );
      }
    }
    const merged = await sourceHistoryJournal.mergeFiles(
      remote,
      batch.files,
      sourceHistoryStateEvents(await localHistories()),
      true,
    );
    const reconciled = mergeSourceHistory(
      merged,
      sourceHistoryStateEvents(await localHistories()),
    );
    same();
    apply(reconciled.histories);
    if (batch.shouldCheckpoint) {
      await dav.publish(
        snapshotPath,
        encodeSourceHistorySnapshot(reconciled),
        `${snapshotPath}.${device}.cache`,
      );
      await sourceHistoryJournal.completeCheckpoint(batch);
      try {
        await dav.remove(`${changesRoot}/${device}.jsonl`);
      } catch (e) {
        log(
          `WebDav: failed to remove checkpointed device history log: ${String(e)}`,
          'warning',
        );
      }
      storage.set(sourceHistoryKeys.initialized, 'true');
    } else {
      const path = await sourceHistoryJournal.copyActiveLogForUpload(run);
      if (path)
        await dav.publish(
          `${changesRoot}/${device}.jsonl`,
          toByteArray(await FS.readFile(path, 'base64')),
        );
    }
    same();
  } finally {
    try {
      if (await sourceHistoryFiles.exists(run))
        await sourceHistoryFiles.remove(run);
    } catch (e) {
      log(
        `WebDav: failed to clean history sync temp directory: ${String(e)}`,
        'warning',
      );
    }
  }
}
