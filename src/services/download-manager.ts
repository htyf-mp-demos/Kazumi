/** TODO(htyf-native): HLS 进程终止后的后续分片调度与可授权公共目录待宿主实现；当前原生后台文件传输与 HLS 分片恢复，见 docs/htyf-migration-gaps.md。 */
import {
  backgroundFile,
  removeBackgroundFiles,
} from '@/services/background-file';
import * as FS from '@dr.pogodin/react-native-fs';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { appStorage } from '@/services/storage';
import { matchDanmaku } from '@/services/danmaku';
import { cacheDownloadDanmaku } from '@/services/download-danmaku';
import { planHls } from '@/services/hls';
import { resolveNestedHlsMedia } from '@/services/hls-ad-filter';
import { readHlsPlaylist, NotHlsPlaylistError } from '@/services/hls-playlist-request';
import { localFileUri, downloadFilePath } from '@/services/download-file';
import { formatDownloadBytes } from '@/utils/downloads';
import { currentDownloadRule, downloadRuleHeaders } from './download-rule-policy';
import { useSettingsStore } from '@/stores/settings-store';
import { log } from '@/services/logger';
import { sourceHttpOrigin } from '@/collector/utils/http-origin';
import { sha256 } from '@/utils/sha256';
import { DownloadHttpError } from './download-errors';
import type { BangumiItem } from '@/types/bangumi';
import type { VideoSource } from '@/collector/models/video-source';
import {
  encodeDanmakuCache,
  type DanmakuEntry,
  type DanmakuInteger,
} from '@/utils/source-danmaku';

export type DownloadTask = {
  id: string;
  bangumi: BangumiItem;
  pluginName: string;
  adBlocker?: boolean;
  episodeIndex: number;
  episodeName: string;
  url: string;
  episodePageUrl?: string;
  roadIndex?: number;
  /** Script play() needs all original line flags and the selected road index. */
  scriptPlayFlags?: string[];
  headers: Record<string, string>;
  /** The resolved headers live only in memory; re-resolve after a restart. */
  needsResolvedHeaders?: boolean;
  state:
    | 'queued'
    | 'resolving'
    | 'downloading'
    | 'paused'
    | 'failed'
    | 'complete';
  progress: number;
  bytes: number;
  downloadedSegments?: number;
  totalSegments?: number;
  speed?: number;
  error?: string;
  /** HTTP status is stored separately so retry does not parse localized text. */
  errorStatus?: number;
  /** A previously resolved episode is being resolved again after failure. */
  recoveringResolvedMedia?: boolean;
  downloadDirectory?: string;
  localUri?: string;
  localPath?: string;
  createdAt: number;
  danmakuKey?: string;
};
/** 下载元数据持久化；进程重启后进行中的任务暂停，用户明确恢复后继续已有分片。 */
export const useDownloadStore = create<{ tasks: DownloadTask[] }>()(
  persist(() => ({ tasks: [] as DownloadTask[] }), {
    name: 'kazumi-downloads',
    storage: createJSONStorage(() => appStorage),
    merge: (saved, current) => ({
      ...current,
      tasks: ((saved as { tasks?: DownloadTask[] })?.tasks ?? []).map(t =>
        t.state === 'downloading' ||
        t.state === 'queued' ||
        t.state === 'resolving'
          ? { ...t, state: 'paused' as const }
          : t,
      ),
    }),
  }),
);
const ROOT = `${FS.DocumentDirectoryPath}/kazumi-htyf/downloads`;
const MIN_DOWNLOAD_FREE_BYTES = 100 * 1024 * 1024;
class InsufficientDownloadStorageError extends Error {
  constructor(availableBytes: number) {
    super(`存储空间不足 (可用: ${formatDownloadBytes(availableBytes)})`);
  }
}
export type DownloadResolution = VideoSource & {
  adBlocker?: boolean;
  transientHeaders?: Record<string, string>;
};
type DownloadResolver = (
  task: DownloadTask,
  signal: AbortSignal,
) => Promise<DownloadResolution>;
let resolver: DownloadResolver | undefined;
export function configureDownloadResolver(next?: DownloadResolver) {
  resolver = next;
}
type TaskControl = {
  cancelled: boolean;
  resumeRequested: boolean;
  jobs: Set<number>;
  abort: AbortController;
  finished: Promise<void>;
};
const running = new Map<string, TaskControl>();
const resolving = new Map<string, TaskControl>();
const resolvedHeaders = new Map<
  string,
  { url: string; headers: Record<string, string> }
>();

function headersForResource(task: DownloadTask, url: string) {
  const session = resolvedHeaders.get(task.id);
  const origin = session && sourceHttpOrigin(session.url);
  if (
    !session ||
    session.url !== task.url ||
    !origin ||
    origin !== sourceHttpOrigin(url)
  )
    return { headers: task.headers, scoped: false };
  const headers = { ...task.headers };
  for (const [key, value] of Object.entries(session.headers)) {
    const old = Object.keys(headers).find(
      name => name.toLowerCase() === key.toLowerCase(),
    );
    if (old) delete headers[old];
    headers[key] = value;
  }
  return { headers, scoped: true };
}

function headerIdentity(value: string) {
  return Array.from(sha256(value), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
const resolveQueue: string[] = [];
const transferQueue: string[] = [];
function createControl() {
  let finish!: () => void;
  const finished = new Promise<void>(resolve => {
    finish = resolve;
  });
  return {
    control: {
      cancelled: false,
      resumeRequested: false,
      jobs: new Set<number>(),
      abort: new AbortController(),
      finished,
    },
    finish,
  };
}
function removeQueued(id: string) {
  for (const queue of [resolveQueue, transferQueue]) {
    const index = queue.indexOf(id);
    if (index >= 0) queue.splice(index, 1);
  }
}
function queueTask(task: DownloadTask, priority = false) {
  removeQueued(task.id);
  const queue = task.url ? transferQueue : resolveQueue;
  if (priority) queue.unshift(task.id);
  else queue.push(task.id);
}
const patch = (id: string, value: Partial<DownloadTask>) =>
  useDownloadStore.setState(s => ({
    tasks: s.tasks.map(t => (t.id === id ? { ...t, ...value } : t)),
  }));
const folder = (id: string) => `${ROOT}/${encodeURIComponent(id)}`;
/** The live download record owns its cache directory. A prepared playback
 * playlist can be in a different directory and must not own this file. */
export function downloadedEpisodeDirectory(
  subject: number,
  plugin: string,
  index: number,
) {
  const task = useDownloadStore
    .getState()
    .tasks.find(
      t =>
        t.bangumi.id === subject &&
        t.pluginName === plugin &&
        t.episodeIndex === index,
    );
  if (!task) return undefined;
  if (task.downloadDirectory) return task.downloadDirectory;
  const path = downloadFilePath(task);
  if (path) {
    const separator = path.lastIndexOf('/');
    if (separator >= 0) return path.slice(0, separator) || '/';
  }
  return folder(task.id);
}
/** Source updateCachedDanmakus checks the repository at completion, independent
 * of the player UI/session that requested the fetch. Removed records do not
 * recreate files; writing does not create a missing directory. */
export async function updateCachedDanmakus(
  subject: number,
  plugin: string,
  index: number,
  entries: DanmakuEntry[],
  bangumiId: DanmakuInteger,
) {
  const directory = downloadedEpisodeDirectory(subject, plugin, index);
  if (directory === undefined) return;
  await FS.writeFile(
    `${directory}/danmaku.json`,
    encodeDanmakuCache(entries, bangumiId),
    'utf8',
  );
}
function startDownloadDanmaku(
  task: Pick<DownloadTask, 'id' | 'bangumi' | 'episodeIndex'>,
) {
  if (useSettingsStore.getState().settings.downloadDanmaku) {
    // Source Future() starts after enqueue and does not block media work.
    setTimeout(() => {
      void cacheDownloadDanmaku({
        fetch: async () => {
          let bangumiId: DanmakuInteger = 0;
          const entries = await matchDanmaku(
            task.bangumi.id,
            task.episodeIndex + 1,
            id => {
              bangumiId = id;
            },
          );
          return { bangumiId, entries };
        },
        read: () => {
          const live = useDownloadStore
            .getState()
            .tasks.find(t => t.id === task.id);
          if (!live) return undefined;
          return {
            state: live.state,
            directory:
              live.downloadDirectory ||
              (live.localPath || live.localUri
                ? (downloadedEpisodeDirectory(
                    live.bangumi.id,
                    live.pluginName,
                    live.episodeIndex,
                  ) ?? '')
                : ''),
          };
        },
        write: (directory, entries, id) =>
          FS.writeFile(
            `${directory}/danmaku.json`,
            encodeDanmakuCache(entries, id),
            'utf8',
          ),
      });
    }, 0);
  }
}
/** 创建或复用单集任务，不覆盖已完成任务。请求头与在线播放使用同一套来源信息。 */
export function enqueueDownload(
  input: Omit<
    DownloadTask,
    'id' | 'state' | 'progress' | 'bytes' | 'createdAt'
  >,
) {
  input = {
    ...input,
    adBlocker: useSettingsStore.getState().settings.forceAdBlocker || input.adBlocker,
  };
  if (input.episodePageUrl) {
    const duplicate = useDownloadStore.getState().tasks.find(
      task =>
        task.bangumi.id === input.bangumi.id &&
        task.pluginName === input.pluginName &&
        (task.episodePageUrl ?? task.url) === input.episodePageUrl,
    );
    if (duplicate) {
      // Older script tasks did not persist their line flags. Re-adding the
      // same episode from the player supplies the missing identity and retries
      // that task instead of silently returning an unusable duplicate.
      if (input.scriptPlayFlags && !duplicate.scriptPlayFlags &&
          (duplicate.state === 'failed' || duplicate.state === 'paused') &&
          !running.has(duplicate.id) && !resolving.has(duplicate.id)) {
        patch(duplicate.id, {
          roadIndex:input.roadIndex,
          scriptPlayFlags:[...input.scriptPlayFlags],
          url:'', headers:{}, needsResolvedHeaders:false,
          recoveringResolvedMedia:true,
        });
        resolvedHeaders.delete(duplicate.id);
        resumeDownload(duplicate.id);
      }
      return duplicate.id;
    }
  }
  const id = `${input.bangumi.id}:${input.pluginName}:${input.episodeIndex}`;
  const old = useDownloadStore.getState().tasks.find(t => t.id === id);
  if (old?.state === 'complete' || running.has(id) || resolving.has(id)) {
    return id;
  }
  resolvedHeaders.delete(id);
  if (old) {
    patch(id, {
      ...input,
      needsResolvedHeaders: false,
      recoveringResolvedMedia: false,
      state: input.url ? 'queued' : 'resolving',
      error: undefined,
      errorStatus: undefined,
    });
  } else {
    useDownloadStore.setState(s => ({
      tasks: [
        {
          ...input,
          id,
          state: input.url ? 'queued' : 'resolving',
          progress: 0,
          bytes: 0,
          createdAt: Date.now(),
        },
        ...s.tasks,
      ],
    }));
  }
  const queued = useDownloadStore.getState().tasks.find(t => t.id === id);
  if (queued) queueTask(queued);
  pump();
  if (input.url) {
    const task = useDownloadStore.getState().tasks.find(t => t.id === id);
    if (task) startDownloadDanmaku(task);
  }
  return id;
}
/** Source skips an episode page URL already present in the same record. */
export function enqueueEpisodeDownload(
  input: Omit<
    DownloadTask,
    'id' | 'state' | 'progress' | 'bytes' | 'createdAt' | 'url' | 'headers'
  > & { episodePageUrl: string },
) {
  return enqueueDownload({ ...input, url: '', headers: {} });
}
export function pauseDownload(id: string) {
  removeQueued(id);
  const active = running.get(id) ?? resolving.get(id);
  if (active) {
    active.cancelled = true;
    active.abort.abort();
    active.resumeRequested = false;
    for (const job of active.jobs) {
      FS.stopDownload(job);
    }
  }
  patch(id, { state: 'paused', speed: 0 });
}
function prepareRetry(task: DownloadTask, resetProgress: boolean) {
  const { configured, rule } = currentDownloadRule(task.pluginName);
  if (configured && !rule) {
    removeQueued(task.id);
    patch(task.id, { state: 'failed', error: `找不到插件 ${task.pluginName}`, speed: 0 });
    return undefined;
  }
  const session = resolvedHeaders.get(task.id);
  // Older saved errors predate the structured field. Only accept our own
  // established HTTP error wording, never arbitrary numbers from messages.
  const legacyStatus = /(?:读取清单失败|下载失败) HTTP (401|403|404|410)\b/.exec(
    task.error ?? '',
  );
  const status =
    task.errorStatus ?? (legacyStatus ? Number(legacyStatus[1]) : undefined);
  const reResolve = Boolean(
    task.episodePageUrl &&
      ((task.needsResolvedHeaders && session?.url !== task.url) ||
        (task.state === 'failed' &&
          status !== undefined &&
          [401, 403, 404, 410].includes(status))),
  );
  if (reResolve) resolvedHeaders.delete(task.id);
  if (!reResolve && rule && !rule.scriptSource && session?.url === task.url) {
    for (const [name, value] of [
      ['user-agent', rule.userAgent],
      ['referer', rule.referer],
    ]) {
      if (!value) continue;
      const old = Object.keys(session.headers).find(
        key => key.toLowerCase() === name,
      );
      if (old) delete session.headers[old];
      session.headers[name] = value;
    }
  }
  const changes: Partial<DownloadTask> = {
    error: undefined,
    errorStatus: undefined,
    ...(resetProgress ? { progress: 0, downloadedSegments: 0 } : {}),
    ...(rule
      ? { adBlocker: useSettingsStore.getState().settings.forceAdBlocker || rule.adBlocker }
      : useSettingsStore.getState().settings.forceAdBlocker
        ? { adBlocker: true }
        : {}),
    ...(rule && task.url ? { headers: downloadRuleHeaders(rule) } : {}),
    ...(reResolve ? { url: '', recoveringResolvedMedia: true } : {}),
  };
  patch(task.id, changes);
  return { ...task, ...changes };
}
export function resumeDownload(id: string) {
  const current = useDownloadStore.getState().tasks.find(row => row.id === id);
  if (
    !current ||
    current.state === 'complete' ||
    current.state === 'downloading' ||
    current.state === 'resolving'
  )
    return;
  const task = prepareRetry(current, true);
  if (!task) return;
  const active = running.get(id) ?? resolving.get(id);
  const nextState = task.url ? 'queued' : 'resolving';
  if (active) {
    if (active.cancelled) {
      active.resumeRequested = true;
      patch(id, { state: nextState, error: undefined });
    }
    return;
  }
  patch(id, { state: nextState, error: undefined });
  queueTask(task);
  pump();
}
/** Source starts a resolved priority item immediately, even above the limit. */
export function priorityDownload(id: string) {
  const current = useDownloadStore.getState().tasks.find(row => row.id === id);
  if (!current || current.state !== 'queued' || running.has(id) || resolving.has(id))
    return;
  const task = prepareRetry(current, false);
  if (!task) return;
  removeQueued(id);
  if (task.url) void execute(task);
  else queueTask(task, true);
  pump();
}
export async function deleteDownload(id: string) {
  const active = running.get(id) ?? resolving.get(id);
  const task = useDownloadStore.getState().tasks.find(t => t.id === id);
  const directory = task
    ? (downloadedEpisodeDirectory(
        task.bangumi.id,
        task.pluginName,
        task.episodeIndex,
      ) ?? folder(id))
    : folder(id);
  pauseDownload(id);
  await active?.finished;
  resolvedHeaders.delete(id);
  await removeBackgroundFiles(directory);
  if (await FS.exists(directory)) {
    await FS.unlink(directory);
  }
  useDownloadStore.setState(s => ({ tasks: s.tasks.filter(t => t.id !== id) }));
}
function pump() {
  const max = useSettingsStore.getState().settings.downloadParallelEpisodes;
  const resolveMax = Math.max(1, Math.min(5, max));
  while (resolving.size < resolveMax && resolveQueue.length) {
    const id = resolveQueue.shift()!;
    const task = useDownloadStore.getState().tasks.find(row => row.id === id);
    if ((task?.state === 'resolving' || task?.state === 'queued') && !task.url && !resolving.has(id) && !running.has(id))
      void resolveEpisode(task);
  }
  while (running.size < max && transferQueue.length) {
    const id = transferQueue.shift()!;
    const task = useDownloadStore.getState().tasks.find(row => row.id === id);
    if (task?.state === 'queued' && task.url && !resolving.has(id) && !running.has(id))
      void execute(task);
  }
}
async function resolveEpisode(task: DownloadTask) {
  const { control, finish } = createControl();
  resolving.set(task.id, control);
  patch(task.id, {
    state: 'resolving',
    error: undefined,
    errorStatus: undefined,
    speed: 0,
  });
  try {
    if (!task.episodePageUrl) throw Error('未找到视频地址');
    if (!resolver) throw Error('视频解析器尚未就绪');
    const source = await resolver(task, control.abort.signal);
    if (control.cancelled) throw Error('已暂停');
    if (!source.url) throw Error('未找到视频地址');
    const isReresolving =
      task.needsResolvedHeaders === true ||
      task.recoveringResolvedMedia === true;
    const transient = source.transientHeaders;
    const hasTransient = Boolean(transient && Object.keys(transient).length);
    if (hasTransient)
      resolvedHeaders.set(task.id, { url: source.url, headers: { ...transient } });
    else resolvedHeaders.delete(task.id);
    task = {
      ...task,
      url: source.url,
      headers: source.headers ?? {},
      needsResolvedHeaders: hasTransient,
      recoveringResolvedMedia: false,
      adBlocker:
        useSettingsStore.getState().settings.forceAdBlocker ||
        (source.adBlocker ?? task.adBlocker),
    };
    patch(task.id, {
      url: task.url,
      headers: task.headers,
      needsResolvedHeaders: task.needsResolvedHeaders,
      recoveringResolvedMedia: false,
      adBlocker: task.adBlocker,
      state: 'queued',
    });
    if (!isReresolving) startDownloadDanmaku(task);
  } catch (error) {
    if (!control.cancelled) {
      patch(task.id, { state: 'failed', error: String(error), speed: 0 });
      log(`下载失败：${String(error)}`, 'error');
    }
  } finally {
    control.cancelled = true;
    resolving.delete(task.id);
    if (control.resumeRequested)
      patch(task.id, { state: task.url ? 'queued' : 'resolving', error: undefined });
    const next = useDownloadStore.getState().tasks.find(row => row.id === task.id);
    if (next && (next.state === 'queued' || (next.state === 'resolving' && !next.url)))
      queueTask(next);
    finish();
    pump();
  }
}
async function execute(task: DownloadTask) {
  const { control, finish } = createControl();
  running.set(task.id, control);
  patch(task.id, {
    state: 'downloading',
    error: undefined,
    errorStatus: undefined,
    speed: 0,
    downloadedSegments: 0,
    totalSegments: 0,
  });
  const dir =
    downloadedEpisodeDirectory(
      task.bangumi.id,
      task.pluginName,
      task.episodeIndex,
    ) ?? folder(task.id);
  let done = 0,
    total = 0,
    bytes = 0;
  let completedSegments = 0,
    totalSegments = 0,
    speedAt = Date.now(),
    speedBytes = 0,
    speed = 0;
  const loadedResources = new Map<string, number>();
  function reportProgress(path: string, loaded: number, length: number) {
    if (control.cancelled) return;
    loadedResources.set(path, loaded);
    const loadedBytes =
        bytes + [...loadedResources.values()].reduce((a, b) => a + b, 0),
      now = Date.now();
    if (now - speedAt >= 500) {
      speed = Math.max(
        0,
        ((loadedBytes - speedBytes) * 1000) / (now - speedAt),
      );
      speedAt = now;
      speedBytes = loadedBytes;
    }
    patch(task.id, {
      bytes: loadedBytes,
      speed,
      progress: total
        ? Math.min(
            0.99,
            totalSegments ? completedSegments / totalSegments : done / total,
          )
        : length
          ? Math.min(0.99, loaded / length)
          : 0,
    });
  }
  const check = () => {
    if (control.cancelled) {
      throw new Error('已暂停');
    }
  };
  // 嵌套主清单的音频/视频共用同一个分片信号量，避免并发数成倍增长。
  const segmentLimit = Math.max(
    1,
    useSettingsStore.getState().settings.downloadParallelSegments,
  );
  let segments = 0;
  const waiters: (() => void)[] = [];
  async function transfer(url: string, path: string, range?: string) {
    if (segments >= segmentLimit)
      await new Promise<void>(resolve => waiters.push(resolve));
    else segments++;
    try {
      await transferResource(url, path, range);
    } finally {
      loadedResources.delete(path);
      const next = waiters.shift();
      if (next) next();
      else segments--;
    }
  }
  async function transferResource(url: string, path: string, range?: string) {
    check();
    const selected = headersForResource(task, url);
    const match = range?.match(/^bytes=(\d+)-(\d+)$/);
    if (range && !match) throw new Error('HLS byte-range 格式无效');
    const start = match ? BigInt(match[1]) : 0n,
      end = match ? BigInt(match[2]) : 0n,
      expectedLength = match ? end - start + 1n : undefined;
    if (expectedLength !== undefined && expectedLength <= 0n)
      throw new Error('HLS byte-range 格式无效');
    const matchesLength = (value: string | number) => {
      const digits = String(value);
      return /^\d+$/.test(digits) && BigInt(digits) === expectedLength;
    };
    // Invalidate legacy ranged fragments that predate response validation.
    const identity = selected.scoped
      ? JSON.stringify([
          'scoped-v1',
          headerIdentity(JSON.stringify([url, range ?? '', selected.headers])),
        ])
      : JSON.stringify(
          range
            ? [url, range, task.headers, 'verified-range-v1']
            : [url, '', task.headers],
        );
    const sidecar = `${path}.source.json`;
    const sameSource =
      (await FS.exists(sidecar)) &&
      (await FS.readFile(sidecar, 'utf8')) === identity;
    if (sameSource && (await FS.exists(path))) {
      const stat = await FS.stat(path);
      if (range ? matchesLength(stat.size) : Number(stat.size) > 0) {
        bytes += Number(stat.size);
        return;
      }
    }
    const part = `${path}.part`;
    // NSFileManager.moveItem does not replace an existing destination.
    // Remove it only after the replacement has been fully downloaded and,
    // for byte ranges, validated.
    const publish = async () => {
      check();
      if (await FS.exists(path)) await FS.unlink(path);
      check();
      await FS.moveFile(part, path);
    };
    // HTTP byte ranges 保留 FS 的 206 校验，其余资源使用宿主后台下载与原生暂停恢复。
    if (!range) {
      const count = await backgroundFile(
        url,
        part,
        selected.headers,
        control.abort.signal,
        (loaded, length) => reportProgress(path, loaded, length),
      );
      if (count !== null) {
        check();
        if (count <= 0) throw new Error('服务器返回空文件');
        await publish();
        await FS.writeFile(sidecar, identity, 'utf8');
        bytes += count;
        return;
      }
    }
    if (await FS.exists(part)) {
      await FS.unlink(part);
    }
    check();
    const download = FS.downloadFile({
      fromUrl: url,
      toFile: part,
      headers: { ...selected.headers, ...(range ? { Range: range } : {}) },
      connectionTimeout: 15000,
      readTimeout: 30000,
      progressInterval: 500,
      progress: e => reportProgress(path, e.bytesWritten, e.contentLength),
    });
    control.jobs.add(download.jobId);
    try {
      const result = await download.promise;
      check();
      if (
        result.statusCode < 200 ||
        result.statusCode >= 300 ||
        (range && result.statusCode !== 206)
      ) {
        throw new DownloadHttpError(
          result.statusCode,
          `下载失败 HTTP ${result.statusCode}`,
        );
      }
      if (result.bytesWritten <= 0) {
        throw new Error('服务器返回空文件');
      }
      if (range) {
        const contentRange = Object.entries(result.headers ?? {}).find(
          ([key]) => key.toLowerCase() === 'content-range',
        )?.[1];
        const received = typeof contentRange === 'string'
          ? /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(contentRange.trim())
          : null;
        if (!received || BigInt(received[1]) !== start || BigInt(received[2]) !== end ||
            (received[3] !== '*' && BigInt(received[3]) <= end) ||
            !matchesLength(result.bytesWritten))
          throw new Error('HLS byte-range 响应不完整或范围不匹配');
        if (!matchesLength((await FS.stat(part)).size))
          throw new Error('HLS byte-range 文件大小不匹配');
        check();
      }
      await publish();
      await FS.writeFile(sidecar, identity, 'utf8');
      bytes += result.bytesWritten;
    } finally {
      control.jobs.delete(download.jobId);
    }
  }
  async function readPlaylist(url: string) {
    check();
    const response = await readHlsPlaylist(
      url,
      headersForResource(task, url).headers,
      control.abort.signal,
    );
    check();
    return response;
  }
  async function playlist(
    url: string,
    name: string,
    depth = 0,
    parents = new Set<string>(),
    initialResponse?: { text: string; url: string },
  ): Promise<void> {
    check();
    if (depth > 8 || parents.has(url)) {
      throw new Error('HLS 子清单循环或嵌套过深');
    }
    const ancestors = new Set(parents);
    ancestors.add(url);
    const response = initialResponse ?? await readPlaylist(url);
    const resolved = response.url;
    const raw = await resolveNestedHlsMedia(
      response.text,
      resolved,
      readPlaylist,
    );
    const plan = planHls(raw, resolved, { adBlocker: task.adBlocker ?? false });
    total += plan.resources.length;
    totalSegments += plan.resources.filter(resource => resource.segment).length;
    patch(task.id, { totalSegments });
    let cursor = 0;
    // 所有资源文件都以所属清单编号作为前缀，避免多音轨/多码率文件名相撞。
    const prefix = name.replace('.m3u8', '');
    let localText = plan.text;
    for (const resource of plan.resources) {
      localText = localText
        .split(resource.file)
        .join(`${prefix}_${resource.file}`);
    }
    async function worker() {
      while (cursor < plan.resources.length) {
        check();
        const resource = plan.resources[cursor++];
        const localName = `${prefix}_${resource.file}`;
        if (resource.playlist) {
          await playlist(resource.url, localName, depth + 1, ancestors);
        } else {
          await transfer(resource.url, `${dir}/${localName}`, resource.range);
        }
        done++;
        if (resource.segment) completedSegments++;
        patch(task.id, {
          progress: Math.min(
            0.99,
            totalSegments
              ? completedSegments / totalSegments
              : done / Math.max(total, 1),
          ),
          downloadedSegments: completedSegments,
          bytes,
        });
      }
    }
    const workers = await Promise.allSettled(
      Array.from(
        {
          length: Math.min(
            useSettingsStore.getState().settings.downloadParallelSegments,
            plan.resources.length,
          ),
        },
        worker,
      ),
    );
    const failure = workers.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    if (failure) throw failure.reason;
    check();
    await FS.writeFile(`${dir}/${name}`, localText, 'utf8');
  }
  try {
    if (!task.url) throw Error('未找到视频地址');
    await FS.mkdir(dir, { NSURLIsExcludedFromBackupKey: true });
    check();
    patch(task.id, { downloadDirectory: dir });
    let freeSpace = -1;
    try {
      freeSpace = (await FS.getFSInfo()).freeSpace;
    } catch {
      // Source skips the check when its native free-space query is unavailable.
    }
    check();
    if (
      Number.isFinite(freeSpace) &&
      freeSpace !== -1 &&
      freeSpace < MIN_DOWNLOAD_FREE_BYTES
    ) {
      throw new InsufficientDownloadStorageError(freeSpace);
    }
    let response: { text: string; url: string } | undefined;
    try {
      response = await readPlaylist(task.url);
    } catch (error) {
      if (!(error instanceof NotHlsPlaylistError)) throw error;
    }
    let local: string;
    if (response) {
      await playlist(task.url, 'index.m3u8', 0, new Set(), response);
      local = `${dir}/index.m3u8`;
    } else {
      local = `${dir}/video.mp4`;
      await transfer(task.url, local);
    }
    check();
    patch(task.id, {
      state: 'complete',
      speed: 0,
      progress: 1,
      bytes,
      localPath: local,
      localUri: localFileUri(local),
    });
    resolvedHeaders.delete(task.id);
    log(`下载完成：${task.bangumi.id} 第${task.episodeIndex + 1}集`);
  } catch (e) {
    if (!control.cancelled) {
      patch(task.id, {
        state: 'failed',
        error: e instanceof InsufficientDownloadStorageError ? e.message : String(e),
        errorStatus: e instanceof DownloadHttpError ? e.status : undefined,
        speed: 0,
      });
      log(`下载失败：${String(e)}`, 'error');
    }
  } finally {
    control.cancelled = true;
    control.abort.abort();
    for (const job of control.jobs) {
      FS.stopDownload(job);
    }
    running.delete(task.id);
    if (control.resumeRequested) {
      patch(task.id, { state: 'queued', error: undefined });
      const next = useDownloadStore.getState().tasks.find(row => row.id === task.id);
      if (next) queueTask(next);
    }
    finish();
    pump();
  }
}
