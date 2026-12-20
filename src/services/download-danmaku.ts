import { log } from '@/services/logger';
import type { DanmakuEntry, DanmakuInteger } from '@/utils/source-danmaku';

export type DownloadDanmakuJob = {
  fetch: () => Promise<{
    bangumiId: DanmakuInteger;
    entries: DanmakuEntry[];
  }>;
  directory: string;
  write: (
    directory: string,
    entries: DanmakuEntry[],
    bangumiId: DanmakuInteger,
  ) => Promise<void>;
};

/** Fetches and writes comments for a completed media download without delaying it. */
export async function cacheDownloadDanmaku(job: DownloadDanmakuJob) {
  try {
    const { bangumiId, entries } = await job.fetch();
    if (bangumiId === 0 || entries.length === 0) return;
    await job.write(job.directory, entries, bangumiId);
  } catch (error) {
    log(
      `DownloadController: failed to fetch danmaku: ${String(error)}`,
      'warning',
    );
  }
}
