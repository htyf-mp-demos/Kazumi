import { useCallback, useRef, useState } from 'react';
import {
  mergeDuplicateDanmaku,
  sourceDanmakuSecond,
  type DanmakuEntry,
} from '@/utils/source-danmaku';
import { useSettingsStore } from '@/stores/settings-store';

/** The persistent player controller applies each batch once. The setting is
 * read at application, and a toInt failure retains the already-added prefix. */
export function useSourceDanmakuData() {
  const current = useRef<DanmakuEntry[]>([]),
    [entries, publish] = useState<DanmakuEntry[]>([]);
  const clear = useCallback(() => {
    current.current = [];
    publish([]);
  }, []);
  const append = useCallback((raw: DanmakuEntry[]) => {
    const batch = useSettingsStore.getState().settings.danmakuDeduplication
      ? mergeDuplicateDanmaku(raw)
      : raw;
    try {
      for (const entry of batch) {
        sourceDanmakuSecond(entry.time);
        current.current.push(entry);
      }
    } finally {
      publish([...current.current]);
    }
  }, []);
  const replace = useCallback(
    (raw: DanmakuEntry[]) => {
      clear();
      append(raw);
    },
    [clear, append],
  );
  return { entries, clear, append, replace };
}
