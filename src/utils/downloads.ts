import type { DownloadTask } from '@/services/download-manager';
import { getDisplayName } from '@/types/bangumi';
export type DownloadRecord = {
  key: string;
  title: string;
  pluginName: string;
  episodes: DownloadTask[];
  createdAt: number;
};
export function groupDownloads(tasks: DownloadTask[]): DownloadRecord[] {
  const records = new Map<string, DownloadRecord>();
  for (const task of tasks) {
    const key = JSON.stringify([task.bangumi.id, task.pluginName]);
    let record = records.get(key);
    if (!record) {
      record = {
        key,
        title: getDisplayName(task.bangumi),
        pluginName: task.pluginName,
        episodes: [],
        createdAt: task.createdAt,
      };
      records.set(key, record);
    }
    record.createdAt = Math.min(record.createdAt, task.createdAt);
    record.episodes.push(task);
  }
  return [...records.values()]
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(record => ({
      ...record,
      episodes: record.episodes.sort((a, b) => a.episodeIndex - b.episodeIndex),
    }));
}
export function formatDownloadBytes(bytes: number) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KB`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
        : `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}
export function formatDownloadSpeed(bytes: number) {
  return bytes < 1024
    ? `${bytes.toFixed(0)} B/s`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KB/s`
      : `${(bytes / 1024 ** 2).toFixed(1)} MB/s`;
}
export function downloadEpisodeStatus(task: DownloadTask) {
  switch (task.state) {
    case 'complete':
      return `已完成 · ${formatDownloadBytes(task.bytes)}`;
    case 'downloading':
      return `${(task.progress * 100).toFixed(0)}% · ${task.downloadedSegments ?? 0}/${task.totalSegments ?? 0} 分片${task.speed && task.speed > 0 ? ` · ${formatDownloadSpeed(task.speed)}` : ''}`;
    case 'paused':
      return `已暂停 · ${(task.progress * 100).toFixed(0)}%`;
    case 'failed':
      return task.error || '下载失败';
    case 'queued':
      return '排队中';
    case 'resolving':
      return '正在解析视频源';
  }
}
