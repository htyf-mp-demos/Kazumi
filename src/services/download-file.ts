import type { DownloadTask } from '@/services/download-manager';
/** A filesystem path and a URL have different escaping rules, especially literal percent signs. */
export function localFileUri(path: string) {
  return `file://${path
    .split('/')
    .map(part => encodeURIComponent(part))
    .join('/')}`;
}
export function downloadFilePath(
  task: Pick<DownloadTask, 'localUri' | 'localPath'>,
) {
  // Before 1.1.68 localUri contained a raw filesystem path after file://.
  return (
    task.localPath ??
    (task.localUri?.startsWith('file://') ? task.localUri.slice(7) : '')
  );
}
export function downloadPlaybackUri(
  task: Pick<DownloadTask, 'localUri' | 'localPath'>,
) {
  const path = downloadFilePath(task);
  return path ? localFileUri(path) : '';
}
