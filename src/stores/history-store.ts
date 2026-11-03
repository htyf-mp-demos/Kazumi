import { sourceSavedProgressMs } from '@/services/playback-policy';
import {
  historyKey,
  historyKind,
  normalizeHistoryState,
  type HistoryKind,
} from '@/utils/history';
import { appStorage, storage } from '@/services/storage';
import { sourceHistoryJournal } from '@/services/source-history-journal';
import { useSettingsStore } from '@/stores/settings-store';
import {
  sourceHistoryFromItem,
  updateSourceHistoryItem,
} from '@/utils/source-history-model';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { WatchHistoryItem } from '@/types/bangumi';

type HistoryState = {
  items: WatchHistoryItem[];
  changes: Record<string, number>;
  upsert: (
    entry: Omit<WatchHistoryItem, 'id' | 'lastWatchTime'> & {
      lastWatchTime?: number;
    },
  ) => void;
  remove: (id: string) => void;
  clearAll: () => void;
  updateProgress: (
    pluginName: string,
    bangumiId: number,
    progressMs: number,
    kind?: HistoryKind,
    durationMs?: number,
  ) => void;
};

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set, get) => ({
      items: [],
      changes: {},
      upsert: entry => {
        if (
          !entry.pluginName ||
          entry.episodeIndex < 0 ||
          useSettingsStore.getState().settings.privateMode
        )
          return;
        const entryKind = historyKind(entry),
          id = historyKey(entry.pluginName, entry.bangumi.id, entryKind);
        const lastWatchTime = entry.lastWatchTime ?? Date.now();
        set(state => {
          const normalized = normalizeHistoryState(state.items, state.changes),
            previous = normalized.items.find(item => item.id === id),
            others = normalized.items.filter(item => item.id !== id);
          return {
            changes: { ...normalized.changes, [id]: lastWatchTime },
            items: [
              updateSourceHistoryItem(
                {
                  ...entry,
                  entryKind,
                  sourceUrl: entry.sourceUrl ?? previous?.sourceUrl,
                  sourceTitle: entry.sourceTitle ?? previous?.sourceTitle,
                  id,
                  lastWatchTime,
                  progressUpdatedAt: {
                    ...previous?.progressUpdatedAt,
                    [entry.episodeIndex]: lastWatchTime,
                  },
                  durations: previous?.durations,
                  progresses: {
                    ...previous?.progresses,
                    [entry.episodeIndex]: entry.progressMs,
                  },
                },
                previous,
              ),
              ...others,
            ].sort((a, b) => b.lastWatchTime - a.lastWatchTime),
          };
        });
        const committed = get().items.find(item => item.id === id);
        if (committed) {
          const h = sourceHistoryFromItem(committed),
            p = h.progresses.get(h.lastWatchEpisode)!;
          void sourceHistoryJournal.appendSafely(() =>
            sourceHistoryJournal.appendProgress(
              h,
              p.episode,
              p.road,
              p.progressMs,
            ),
          );
        }
      },
      remove: id => {
        const previous = get().items.find(item => item.id === id);
        let committed = false;
        try {
          set(state => {
            const next = {
              items: state.items.filter(item => item.id !== id),
              changes: { ...state.changes, [id]: Date.now() },
            };
            storage.set(
              'kazumi-history',
              JSON.stringify({ state: next, version: 1 }),
            );
            committed = true;
            return next;
          });
        } catch (error) {
          if (!committed) throw error;
        }
        if (previous)
          void sourceHistoryJournal.appendSafely(() =>
            sourceHistoryJournal.appendDelete(sourceHistoryFromItem(previous)),
          );
      },
      clearAll: () => {
        let committed = false;
        try {
          set(state => {
            const next = {
              items: [],
              changes: {
                ...state.changes,
                ...Object.fromEntries(
                  state.items.map(item => [item.id, Date.now()]),
                ),
              },
            };
            storage.set(
              'kazumi-history',
              JSON.stringify({ state: next, version: 1 }),
            );
            committed = true;
            return next;
          });
        } catch (error) {
          if (!committed) throw error;
        }
        void sourceHistoryJournal.appendSafely(() =>
          sourceHistoryJournal.appendClear(),
        );
      },
      updateProgress: (
        pluginName,
        bangumiId,
        progressMs,
        kind = 'online',
        durationMs = 0,
      ) => {
        if (useSettingsStore.getState().settings.privateMode) return;
        const id = historyKey(pluginName, bangumiId, kind);
        set(state => ({
          changes: { ...state.changes, [id]: Date.now() },
          items: state.items.map(item =>
            item.id === id
              ? updateSourceHistoryItem(
                  {
                    ...item,
                    progressMs: sourceSavedProgressMs(progressMs, durationMs),
                    durations: {
                      ...item.durations,
                      ...(durationMs > 0
                        ? { [item.episodeIndex]: durationMs }
                        : {}),
                    },
                    progressUpdatedAt: {
                      ...item.progressUpdatedAt,
                      [item.episodeIndex]: Date.now(),
                    },
                    progresses: {
                      ...item.progresses,
                      [item.episodeIndex]: sourceSavedProgressMs(
                        progressMs,
                        durationMs,
                      ),
                    },
                    lastWatchTime: Date.now(),
                  },
                  item,
                )
              : item,
          ),
        }));
        const committed = get().items.find(item => item.id === id);
        if (committed) {
          const h = sourceHistoryFromItem(committed),
            p = h.progresses.get(h.lastWatchEpisode)!;
          void sourceHistoryJournal.appendSafely(() =>
            sourceHistoryJournal.appendProgress(
              h,
              p.episode,
              p.road,
              p.progressMs,
            ),
          );
        }
      },
    }),
    {
      name: 'kazumi-history',
      version: 1,
      migrate: saved => {
        const value = saved as {
          items?: WatchHistoryItem[];
          changes?: Record<string, number>;
        };
        return normalizeHistoryState(value.items ?? [], value.changes ?? {});
      },
      storage: createJSONStorage(() => appStorage),
    },
  ),
);

export function findHistoryForBangumi(
  items: WatchHistoryItem[],
  bangumiId: number,
): WatchHistoryItem | undefined {
  return items.find(item => item.bangumi.id === bangumiId);
}
