import * as FS from '@dr.pogodin/react-native-fs';
import { create } from 'zustand';
import { sha256 } from '@/utils/sha256';
import { acceleratedImageUrl } from '@/services/network-acceleration';
const ROOT = `${FS.CachesDirectoryPath ?? FS.DocumentDirectoryPath}/kazumi-htyfappfdee60c7512d0b292a63f252e8e64f16/images`;
const pending = new Map<string, Promise<string>>();
const jobs = new Set<number>();
let generation = 0;
let writes = 0;
export const useImageCacheRevision = create<{ revision: number }>(() => ({
  revision: 0,
}));
/** 只清理本小程序目录；缓存失败时由图片组件回退网络，不影响内容主流程。 */
export async function imageCacheSize() {
  if (!(await FS.exists(ROOT))) return 0;
  return (await FS.readDir(ROOT)).reduce(
    (sum, file) => sum + Number(file.size),
    0,
  );
}
export async function clearImageCache() {
  generation++;
  for (const id of jobs) FS.stopDownload(id);
  pending.clear();
  if (await FS.exists(ROOT)) await FS.unlink(ROOT);
  useImageCacheRevision.setState(s => ({ revision: s.revision + 1 }));
}
async function prune() {
  const files = (await FS.readDir(ROOT))
    .filter(file => file.isFile() && !file.name.endsWith('.part'))
    .sort((a, b) => Number(a.mtime ?? 0) - Number(b.mtime ?? 0));
  let size = files.reduce((sum, file) => sum + Number(file.size), 0);
  for (const file of files) {
    if (size <= 128 * 1024 * 1024) break;
    await FS.unlink(file.path);
    size -= Number(file.size);
  }
}
export function cachedImage(
  uri: string,
  headers?: Record<string, string>,
): Promise<string> {
  uri = acceleratedImageUrl(uri);
  const identity = JSON.stringify([uri, headers ?? {}]);
  const current = pending.get(identity);
  if (current) return current;
  const at = generation;
  const hash = Array.from(sha256(identity), v =>
    v.toString(16).padStart(2, '0'),
  ).join('');
  const path = `${ROOT}/${hash}.image`;
  const work = (async () => {
    if (await FS.exists(path)) return `file://${path}`;
    await FS.mkdir(ROOT, { NSURLIsExcludedFromBackupKey: true });
    if (at !== generation) throw new Error('图片缓存已更新');
    const part = `${path}.${at}.part`;
    const job = FS.downloadFile({
      fromUrl: uri,
      toFile: part,
      headers,
      connectionTimeout: 8000,
      readTimeout: 12000,
    });
    jobs.add(job.jobId);
    try {
      const response = await job.promise;
      if (at !== generation) throw new Error('图片缓存已更新');
      if (
        response.statusCode < 200 ||
        response.statusCode >= 300 ||
        response.bytesWritten <= 0
      )
        throw new Error('图片缓存请求失败');
      await FS.moveFile(part, path);
      if (++writes % 20 === 0) await prune();
      return `file://${path}`;
    } finally {
      jobs.delete(job.jobId);
      if (await FS.exists(part)) await FS.unlink(part);
    }
  })().finally(() => {
    if (pending.get(identity) === work) pending.delete(identity);
  });
  pending.set(identity, work);
  return work;
}

/** 某些宿主的原生 Image 无法打开缓存 file URI 时，读取本应用文件作 data URI。 */
export async function cachedImageDataUri(fileUri: string): Promise<string> {
  const prefix = `file://${ROOT}/`;
  if (!fileUri.startsWith(prefix)) throw new Error('图片文件不属于本应用缓存');
  const data = await FS.readFile(fileUri.slice(7), 'base64');
  const mime = data.startsWith('/9j/')
    ? 'image/jpeg'
    : data.startsWith('iVBOR')
      ? 'image/png'
      : data.startsWith('R0lGOD')
        ? 'image/gif'
        : data.startsWith('UklGR')
          ? 'image/webp'
          : 'image/png';
  return `data:${mime};base64,${data}`;
}
