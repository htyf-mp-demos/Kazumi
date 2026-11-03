import { fetchCalendar, fetchJsonFromMirrors } from '@/services/bangumi-api';
import { bangumiPublicUrl } from '@/services/network-acceleration';
import { useSettingsStore } from '@/stores/settings-store';
import { log } from '@/services/logger';
import { parseBangumiItem, type BangumiItem } from '@/types/bangumi';
import {
  timelineAirWeekday,
  timelineSeason,
  timelineSeasonRange,
  sortTimelineCalendar,
  type TimelineSort,
} from '@/utils/timeline';

const headers = {
  Accept: 'application/json',
  'User-Agent': 'Predidit/Kazumi (https://github.com/Predidit/Kazumi)',
};

/** Source's historical pages share day lists. Sorting while another page is
 * pending changes the accumulated order before that page appends. React always
 * receives copies so a later append cannot mutate an earlier rendered snapshot. */
export class TimelineSeasonProgress {
  private rows: BangumiItem[][] = Array.from({ length: 7 }, () => []);

  append(items: BangumiItem[]) {
    for (const item of items) {
      const day = timelineAirWeekday(item);
      if (item.id > 0 && day >= 1 && day <= 7) this.rows[day - 1].push(item);
    }
  }

  snapshot(): BangumiItem[][] {
    return this.rows.map(day => [...day]);
  }

  sort(sort: TimelineSort): BangumiItem[][] {
    this.rows = sortTimelineCalendar(this.rows, sort);
    return this.snapshot();
  }
}

/** Source historical-season loading: one cached mirror request or exactly four
 * official rank pages. Individual failed pages are empty as in BangumiApi;
 * successful prior pages survive. The caller applies sorting/filtering and
 * treats an all-empty historical result as a failed load. */
export async function fetchTimelineSeason(
  season: number,
  now = new Date(),
  onProgress?: (progress: TimelineSeasonProgress) => void,
): Promise<BangumiItem[][]> {
  if (season === timelineSeason(now)) return fetchCalendar();
  const [start, end] = timelineSeasonRange(season);
  const mode = useSettingsStore.getState().settings.bangumiAcceleration;
  if (mode === 'ech') bangumiPublicUrl('https://api.bgm.tv');
  if (mode === 'mirror') {
    const query = new URLSearchParams({ start, end });
    const json = await fetchJsonFromMirrors(
      [{ url: 'https://api.kazumi.fyi', headers }],
      `/kazumi/v1/calendar/season?${query}`,
    );
    return Array.from({ length: 7 }, (_, day) =>
      ((json[String(day + 1)] ?? []) as { subject?: Record<string, unknown> }[])
        .filter(row => row.subject && typeof row.subject === 'object')
        .map(row => parseBangumiItem(row.subject!))
        .filter(row => row.id > 0),
    );
  }
  const calendar = new TimelineSeasonProgress();
  for (let page = 0; page < 4; page++) {
    try {
      const json = await fetchJsonFromMirrors(
        [{ url: 'https://api.bgm.tv', headers }],
        `/v0/search/subjects?limit=20&offset=${page * 20}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            keyword: '',
            sort: 'rank',
            filter: {
              type: [2],
              tag: ['日本'],
              air_date: [`>=${start}`, `<${end}`],
              rank: ['>0', '<=99999'],
              nsfw: true,
            },
          }),
        },
      );
      calendar.append(
        (json.data ?? [])
          .filter(
            (raw: unknown) =>
              raw && typeof raw === 'object' && !Array.isArray(raw),
          )
          .map(parseBangumiItem),
      );
    } catch (error) {
      // Source BangumiApi catches a page failure and continues the four-page loop.
      log(
        `Network: resolve historical calendar page ${page} failed: ${String(error)}`,
        'error',
      );
    }
    onProgress?.(calendar);
  }
  return calendar.snapshot();
}
