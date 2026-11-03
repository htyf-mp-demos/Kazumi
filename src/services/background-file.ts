import {
  createDownloadTask,
  getExistingDownloadTasks,
  completeHandler,
  type DownloadTask,
} from '@kesha-antonov/react-native-background-downloader';
import { sha256 } from '@/utils/sha256';
import { log } from '@/services/logger';
import { DownloadHttpError } from './download-errors';
const OWNER = 'kazumi.htyfappfdee60c7512d0b292a63f252e8e64f16';
const tasks = new Map<string, DownloadTask>();
let initialized: Promise<boolean> | null = null;
function initialize() {
  return (initialized ??= (async () => {
    try {
      for (const task of await getExistingDownloadTasks())
        if (task.metadata.owner === OWNER) tasks.set(task.id, task);
      return true;
    } catch (e) {
      log(`宿主后台下载不可用，使用前台下载：${String(e)}`, 'error');
      return false;
    }
  })());
}
/** 宿主共享原生模块：只管理本小程序 owner/id 的任务；没有模块时显式降级到前台传输。 */
export async function backgroundFile(
  url: string,
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  onProgress: (bytes: number, total: number) => void,
): Promise<number | null> {
  if (!(await initialize())) return null;
  if (signal.aborted) throw new Error('已暂停');
  const source = JSON.stringify([url, headers]);
  const hash = Array.from(sha256(`${path}:${source}`), n =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  const id = `${OWNER}.${hash}`;
  for (const task of tasks.values())
    if (task.metadata.path === path && task.id !== id) {
      await task.stop();
      tasks.delete(task.id);
    }
  let task = tasks.get(id);
  if (task && ['FAILED', 'STOPPED'].includes(task.state)) {
    await task.stop();
    tasks.delete(id);
    task = undefined;
  }
  const existing = Boolean(task);
  task ??= createDownloadTask({
    id,
    url,
    destination: path,
    headers,
    metadata: { owner: OWNER, path, source: hash },
    isAllowedOverMetered: true,
  });
  tasks.set(id, task);
  const active = task;
  return new Promise<number>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, bytes = 0) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', pause);
      if (error) reject(error);
      else resolve(bytes);
    };
    const pause = () => {
      void active
        .pause()
        .catch(async () => {
          await active.stop();
          tasks.delete(id);
        })
        .then(
          () => finish(new Error('已暂停')),
          error => finish(new Error(String(error))),
        );
    };
    signal.addEventListener('abort', pause, { once: true });
    active
      .progress(p => {
        if (!signal.aborted) onProgress(p.bytesDownloaded, p.bytesTotal);
      })
      .done(p => {
        tasks.delete(id);
        completeHandler(id);
        finish(undefined, p.bytesDownloaded);
      })
      .error(e => {
        tasks.delete(id);
        const message = `后台下载失败：${e.error}`;
        finish(
          Number.isInteger(e.errorCode) &&
            e.errorCode >= 100 &&
            e.errorCode <= 599
            ? new DownloadHttpError(e.errorCode, message)
            : new Error(message),
        );
      });
    if (signal.aborted) {
      pause();
      return;
    }
    if (active.state === 'DONE') {
      tasks.delete(id);
      completeHandler(id);
      finish(undefined, active.bytesDownloaded);
    } else if (existing && active.state === 'PAUSED')
      void active.resume().catch(e => finish(new Error(String(e))));
    else if (!existing) active.start();
  });
}
/** 删除时停止本小程序指定目录的所有在途/暂停原生任务，再由文件层删除目录。 */
export async function removeBackgroundFiles(directory: string) {
  if (!(await initialize())) return;
  for (const task of tasks.values())
    if (
      typeof task.metadata.path === 'string' &&
      task.metadata.path.startsWith(`${directory}/`)
    ) {
      await task.stop();
      tasks.delete(task.id);
    }
}
