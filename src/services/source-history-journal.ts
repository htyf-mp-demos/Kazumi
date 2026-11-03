import * as FS from '@dr.pogodin/react-native-fs';
import { decodeBase64Bytes as toByteArray } from '@/utils/base64';
import { getRandomBytesAsync } from 'expo-crypto';
import { storage } from '@/services/storage';
import { useSettingsStore } from '@/stores/settings-store';
import { log } from '@/services/logger';
import { sourceTrim } from '@/utils/source-string';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import {
  emptySourceHistorySnapshot,
  encodeSourceHistoryEvents,
  parseSourceHistoryJson,
  sourceHistoryEventFromJson,
  sourceHistoryKey,
  sourceHistoryNow,
  SourceHistoryStreamMerger,
  type SourceHistory,
  type SourceHistoryEvent,
  type SourceHistorySnapshot,
} from '@/utils/source-history-sync';

export type SourceHistoryFiles = {
  exists(path: string): Promise<boolean>;
  size(path: string): Promise<number>;
  mkdir(path: string): Promise<void>;
  read(path: string, length: number, position: number): Promise<Uint8Array>;
  write(path: string, content: string): Promise<void>;
  append(path: string, content: string): Promise<void>;
  copy(source: string, target: string): Promise<void>;
  move(source: string, target: string): Promise<void>;
  remove(path: string): Promise<void>;
  list(
    path: string,
  ): Promise<
    { path: string; name: string; directory: boolean; modified: number }[]
  >;
};
export const sourceHistoryFiles: SourceHistoryFiles = {
  exists: FS.exists,
  size: async p => Number((await FS.stat(p)).size),
  mkdir: FS.mkdir,
  read: async (path, length, position) =>
    toByteArray(await FS.read(path, length, position, 'base64')),
  write: (p, v) => FS.writeFile(p, v, 'utf8'),
  append: (p, v) => FS.appendFile(p, v, 'utf8'),
  copy: FS.copyFile,
  move: FS.moveFile,
  remove: FS.unlink,
  list: async p =>
    (await FS.readDir(p)).map(e => ({
      path: e.path,
      name: e.name,
      directory: e.isDirectory(),
      modified: e.mtime?.getTime() ?? NaN,
    })),
};
export class SourceHistoryQueue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(action: () => Promise<T>): Promise<T> {
    const job = this.tail.then(action, action);
    this.tail = job.catch(() => undefined);
    return job;
  }
}
export const sourceHistoryRoot = `${FS.DocumentDirectoryPath}/kazumi-htyf/webdavTemp`;
export const sourceHistoryCheckpointBytes = 1024 * 1024;
export const sourceHistoryPendingPrefix = 'history.local.pending.';
export const sourceHistoryKeys = {
  device: 'kazumi-history-sync-device-id',
  sequence: 'kazumi-history-sync-sequence',
  initialized: 'kazumi-history-sync-snapshot-initialized',
};
export type SourceHistoryLogBatch = {
  files: string[];
  shouldCheckpoint: boolean;
};
type LocalValues = Pick<typeof storage, 'getString' | 'set'>;
/** Separate sequence/log queues match Source's append and rotation boundaries.
 * Old pending files are retained until snapshot publication succeeds. */
export class SourceHistoryJournal {
  private localQueue = new SourceHistoryQueue();
  private sequenceQueue = new SourceHistoryQueue();
  private writes: Promise<unknown> = Promise.resolve();
  private captureSequence = 0;
  readonly active: string;
  constructor(
    readonly files: SourceHistoryFiles,
    readonly root: string,
    private values: LocalValues,
    private random = getRandomBytesAsync,
    private now = sourceHistoryNow,
  ) {
    this.active = root + '/history.local.jsonl';
  }
  getDeviceId() {
    return this.sequenceQueue.run(async () => {
      const old = this.values.getString(sourceHistoryKeys.device);
      if (old) return old;
      const bytes = await this.random(16);
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join(
        '',
      );
      const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      this.values.set(sourceHistoryKeys.device, id);
      return id;
    });
  }
  nextSequence() {
    return this.sequenceQueue.run(async () => {
      const next = BigInt.asIntN(
        64,
        BigInt(this.values.getString(sourceHistoryKeys.sequence) ?? '0') + 1n,
      );
      this.values.set(sourceHistoryKeys.sequence, String(next));
      return next;
    });
  }
  appendEvents(events: Iterable<SourceHistoryEvent>) {
    const content = encodeSourceHistoryEvents(events);
    if (!content) return Promise.resolve();
    return this.localQueue.run(async () => {
      await this.files.mkdir(this.root);
      await this.files.append(this.active, content);
    });
  }
  async appendProgress(
    h: SourceHistory,
    episode: bigint,
    road: bigint,
    progressMs: bigint,
    updatedAt = h.lastWatchTime,
  ) {
    const device = await this.getDeviceId(),
      first = await this.nextSequence(),
      second = await this.nextSequence();
    const common = {
      deviceId: device,
      updatedAt,
      entityKey: sourceHistoryKey(h),
      bangumiItem: h.bangumiItem,
      adapterName: h.adapterName,
      episode,
      entryKind: h.entryKind,
      episodePageUrl: h.episodePageUrl,
    };
    await this.appendEvents([
      {
        ...common,
        eventId: `${device}:${first}`,
        seq: first,
        op: 'upsertProgress',
        road,
        progressMs,
        carriesWatchState: false,
      },
      {
        ...common,
        eventId: `${device}:${second}`,
        seq: second,
        op: 'upsertWatchState',
        lastSrc: h.lastSrc,
        lastWatchEpisodeName: h.lastWatchEpisodeName,
        carriesWatchState: true,
      },
    ]);
  }
  async appendDelete(h: SourceHistory) {
    const device = await this.getDeviceId(),
      seq = await this.nextSequence();
    await this.appendEvents([
      {
        deviceId: device,
        seq,
        eventId: `${device}:${seq}`,
        op: 'deleteHistory',
        updatedAt: this.now(),
        entityKey: sourceHistoryKey(h),
        carriesWatchState: false,
      },
    ]);
  }
  async appendClear() {
    const device = await this.getDeviceId(),
      seq = await this.nextSequence();
    await this.appendEvents([
      {
        deviceId: device,
        seq,
        eventId: `${device}:${seq}`,
        op: 'clearAll',
        updatedAt: this.now(),
        carriesWatchState: false,
      },
    ]);
  }
  /** Called after the durable local record commit. Failures are logged and do
   * not undo playback; consumed sequence numbers are never reused. */
  appendSafely(action: () => Promise<void>) {
    const settings = useSettingsStore.getState().settings;
    if (!settings.webDavEnable || !settings.webDavEnableHistory)
      return Promise.resolve();
    const job = action().catch(error =>
      log(
        `HistorySync: failed to append local change: ${String(error)}`,
        'error',
      ),
    );
    const previous = this.writes;
    this.writes = Promise.all([previous, job]);
    return job;
  }
  async settleWrites() {
    await this.writes;
  }
  async prepareLocalLogs(
    run: string,
    forceCheckpoint: boolean,
  ): Promise<SourceHistoryLogBatch> {
    await this.settleWrites();
    return this.localQueue.run(async () => {
      await this.files.mkdir(this.root);
      await this.files.mkdir(run);
      const pending = (await this.files.list(this.root))
        .filter(e => !e.directory && this.isPending(e.path))
        .map(e => e.path)
        .sort();
      const activeLength = (await this.files.exists(this.active))
        ? await this.files.size(this.active)
        : 0;
      let pendingLength = 0;
      for (const p of pending)
        if (await this.files.exists(p))
          pendingLength += await this.files.size(p);
      const shouldCheckpoint =
        forceCheckpoint ||
        pending.length > 0 ||
        activeLength + pendingLength > sourceHistoryCheckpointBytes;
      if (shouldCheckpoint) {
        if (activeLength > 0) {
          const target = `${this.root}/${sourceHistoryPendingPrefix}${this.now() * 1000n}.${this.captureSequence++}.jsonl`;
          await this.files.move(this.active, target);
          pending.push(target);
        }
        return { files: pending.sort(), shouldCheckpoint: true };
      }
      if (!activeLength) return { files: [], shouldCheckpoint: false };
      const copy = run + '/local-events.jsonl';
      await this.files.copy(this.active, copy);
      return { files: [copy], shouldCheckpoint: false };
    });
  }
  completeCheckpoint(batch: SourceHistoryLogBatch) {
    return this.localQueue.run(async () => {
      if (!batch.shouldCheckpoint) return;
      for (const p of batch.files)
        if (this.isPending(p) && (await this.files.exists(p)))
          await this.files.remove(p);
    });
  }
  private isPending(path: string) {
    const name = path.slice(path.lastIndexOf('/') + 1);
    return (
      name.startsWith(sourceHistoryPendingPrefix) && name.endsWith('.jsonl')
    );
  }
  async forEachLine(
    path: string,
    tolerate: boolean,
    consume: (line: string) => Promise<void> | void,
  ) {
    const decoder = new SourceHistoryUtf8Decoder(tolerate),
      size = await this.files.size(path);
    let position = 0,
      tail = '';
    const text = async (chunk: string, final = false) => {
      tail += chunk;
      let start = 0;
      for (let i = 0; i < tail.length; i++) {
        if (tail[i] !== '\r' && tail[i] !== '\n') continue;
        if (tail[i] === '\r' && i + 1 === tail.length && !final) break;
        await consume(tail.slice(start, i));
        if (tail[i] === '\r' && tail[i + 1] === '\n') i++;
        start = i + 1;
      }
      tail = tail.slice(start);
      if (final && tail) {
        await consume(tail);
        tail = '';
      }
    };
    while (position < size) {
      const length = Math.min(65536, size - position),
        bytes = await this.files.read(path, length, position);
      if (!bytes.length) throw Error('History file truncated during read');
      position += bytes.length;
      await text(decoder.convert(bytes));
    }
    await text(decoder.convert(new Uint8Array(), true), true);
  }
  async mergeFiles(
    snapshot: SourceHistorySnapshot,
    paths: string[],
    events: Iterable<SourceHistoryEvent>,
    tolerateMalformedLines = false,
  ) {
    const merger = new SourceHistoryStreamMerger(snapshot);
    for (const path of paths) {
      let skipped = 0;
      await this.forEachLine(path, tolerateMalformedLines, raw => {
        const line = sourceTrim(raw);
        if (!line) return;
        try {
          merger.add(sourceHistoryEventFromJson(parseSourceHistoryJson(line)));
        } catch (error) {
          if (!tolerateMalformedLines) throw error;
          skipped++;
        }
      });
      if (skipped)
        log(
          `HistorySync: skipped ${skipped} malformed line(s) in local event log ${path}`,
          'warning',
        );
    }
    merger.addAll(events);
    return merger.snapshot(this.now());
  }
  async copyActiveLogForUpload(run: string) {
    await this.settleWrites();
    return this.localQueue.run(async () => {
      if (
        !(await this.files.exists(this.active)) ||
        !(await this.files.size(this.active))
      )
        return null;
      const target = run + '/local-events-upload.jsonl',
        probe = new SourceHistoryStreamMerger(
          emptySourceHistorySnapshot(this.now()),
        );
      let invalid = 0,
        valid = 0;
      await this.files.write(target, '');
      await this.forEachLine(this.active, true, async raw => {
        const line = sourceTrim(raw);
        if (!line) return;
        try {
          probe.add(sourceHistoryEventFromJson(parseSourceHistoryJson(line)));
        } catch {
          invalid++;
          return;
        }
        await this.files.append(target, line + '\n');
        valid++;
      });
      if (invalid) {
        log(
          `HistorySync: dropped ${invalid} malformed line(s) from local event log upload`,
          'warning',
        );
        try {
          const repair = this.active + '.repair';
          if (await this.files.exists(repair)) await this.files.remove(repair);
          await this.files.copy(target, repair);
          // RNFS/iOS moveItemAtPath cannot overwrite as Dart File.rename can.
          // Retain the original as a checkpoint-pending log before installing
          // the repair. Either interruption leaves all valid events recoverable.
          const pending = `${this.root}/${sourceHistoryPendingPrefix}${this.now() * 1000n}.${this.captureSequence++}.jsonl`;
          await this.files.move(this.active, pending);
          await this.files.move(repair, this.active);
        } catch (e) {
          log(
            `HistorySync: failed to repair local event log: ${String(e)}`,
            'warning',
          );
        }
      }
      return valid ? target : null;
    });
  }
}
export const sourceHistoryJournal = new SourceHistoryJournal(
  sourceHistoryFiles,
  sourceHistoryRoot,
  storage,
);
