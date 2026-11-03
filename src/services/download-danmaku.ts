import { log } from '@/services/logger';
import type { DanmakuEntry, DanmakuInteger } from '@/utils/source-danmaku';

export type DownloadDanmakuJob = {
  fetch: () => Promise<{
    bangumiId: DanmakuInteger;
    entries: DanmakuEntry[];
  }>;
  read: () => { state: string; directory: string } | undefined;
  write: (
    directory: string,
    entries: DanmakuEntry[],
    bangumiId: DanmakuInteger,
  ) => Promise<void>;
};

/** Source _fetchAndCacheDanmakuAsync is independent of media completion and
 * cancellation. Only its live repository checks decide whether it can write. */
export async function cacheDownloadDanmaku(job: DownloadDanmakuJob) {
  try {
    const { bangumiId, entries } = await job.fetch();
    if (bangumiId === 0 || entries.length === 0) return;
    for (let i = 0; i < 10; i++) {
      const record = job.read();
      if (!record || record.state === 'failed' || record.state === 'paused')
        return;
      if (record.directory) {
        await job.write(record.directory, entries, bangumiId);
        return;
      }
      await new Promise<void>(resolve => setTimeout(resolve, 3000));
    }
    log(
      'DownloadController: downloadDirectory not ready, skipping danmaku cache',
      'warning',
    );
  } catch (error) {
    log(
      `DownloadController: failed to fetch danmaku: ${String(error)}`,
      'warning',
    );
  }
}
