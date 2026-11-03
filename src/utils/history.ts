import type { WatchHistoryItem } from '@/types/bangumi';
export type HistoryKind = 'online' | 'offline';
export type HistoryFilter = 'all' | HistoryKind;
export function historyKind(
  entry: Pick<WatchHistoryItem, 'entryKind' | 'episodeHref'>,
): HistoryKind {
  if (entry.entryKind === 'online' || entry.entryKind === 'offline')
    return entry.entryKind;
  return entry.episodeHref.startsWith('file://') ? 'offline' : 'online';
}
export const historyKey = (
  plugin: string,
  subject: number,
  kind: HistoryKind,
) => `${plugin}:${subject}::${kind}`;
/** Old HTYF saves used one key for both playback kinds; retain records and deletion clocks. */
export function normalizeHistoryState(
  items: WatchHistoryItem[],
  changes: Record<string, number>,
) {
  const normalizedChanges: Record<string, number> = {};
  for (const [key, at] of Object.entries(changes)) {
    if (/::(?:online|offline)$/.test(key))
      normalizedChanges[key] = Math.max(normalizedChanges[key] ?? 0, at);
    else
      for (const kind of ['online', 'offline'])
        normalizedChanges[`${key}::${kind}`] = Math.max(
          normalizedChanges[`${key}::${kind}`] ?? 0,
          at,
        );
  }
  return {
    items: items.map(item => {
      const entryKind = historyKind(item),
        id = historyKey(item.pluginName, item.bangumi.id, entryKind);
      if (changes[item.id] !== undefined)
        normalizedChanges[id] = Math.max(
          normalizedChanges[id] ?? 0,
          changes[item.id],
        );
      return { ...item, entryKind, id };
    }),
    changes: normalizedChanges,
  };
}
export type HistoryGroup = {
  key: string;
  date: Date;
  entries: WatchHistoryItem[];
};
export function groupHistory(
  entries: WatchHistoryItem[],
  query = '',
  source: HistoryFilter = 'all',
) {
  const keyword = query.trim().toLowerCase(),
    groups: HistoryGroup[] = [];
  const filtered = entries
    .filter(
      entry =>
        (source === 'all' || source === historyKind(entry)) &&
        (!keyword ||
          [
            entry.bangumi.name,
            entry.bangumi.nameCn,
            ...(entry.bangumi.aliases ?? []),
            entry.pluginName,
          ].some(value => value.toLowerCase().includes(keyword))),
    )
    .sort((a, b) => b.lastWatchTime - a.lastWatchTime);
  for (const entry of filtered) {
    const time = new Date(entry.lastWatchTime),
      date = new Date(time.getFullYear(), time.getMonth(), time.getDate()),
      key = String(date.getTime());
    if (groups.at(-1)?.key !== key) groups.push({ key, date, entries: [] });
    groups.at(-1)!.entries.push(entry);
  }
  return groups;
}
export function historyDateLabel(date: Date, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.getTime() === today.getTime()) return '今天';
  if (date.getTime() === yesterday.getTime()) return '昨天';
  return `${date.getFullYear() === today.getFullYear() ? '' : `${date.getFullYear()}年`}${date.getMonth() + 1}月${date.getDate()}日`;
}
export function historyPosition(entry: WatchHistoryItem) {
  const seconds = Math.floor(
    (entry.progresses?.[entry.episodeIndex] ?? entry.progressMs) / 1000,
  );
  if (seconds <= 0) return '';
  const s = String(seconds % 60).padStart(2, '0'),
    m = String(Math.floor(seconds / 60) % 60).padStart(2, '0'),
    h = Math.floor(seconds / 3600);
  return `看到 ${h ? `${h}:${m}` : Math.floor(seconds / 60)}:${s}`;
}
export const historyTime = (at: number) => {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};
