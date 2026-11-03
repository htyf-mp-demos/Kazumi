import { create } from 'zustand';
import { storage } from '@/services/storage';
import { appendLogEntry, clearLogFile } from '@/services/log-file';
import {
  persistsLog,
  sanitizeLogMessage,
  type LogEntry,
} from '@/services/log-format';
export type { LogEntry } from '@/services/log-format';

/** Recent in-memory entries are capped; the source-style warning/error file is not. */
export const useLogStore = create<{ entries: LogEntry[] }>(() => {
  try {
    return { entries: JSON.parse(storage.getString('kazumi-logs') ?? '[]') };
  } catch {
    return { entries: [] };
  }
});
export function log(
  message: string,
  level: LogEntry['level'] = 'info',
  force = false,
) {
  const safe = sanitizeLogMessage(message);
  const previous = useLogStore.getState().entries;
  const entry = { at: Date.now(), level, message: safe };
  if (persistsLog(level) || force)
    void appendLogEntry(entry, previous).catch(() => undefined);
  const entries = [entry, ...previous].slice(0, 300);
  useLogStore.setState({ entries });
  try {
    storage.set('kazumi-logs', JSON.stringify(entries));
  } catch {
    // Diagnostics must not break the operation being reported. The in-memory
    // entry remains available, and the next successful write includes it.
  }
}
export async function clearLogs() {
  await clearLogFile();
  useLogStore.setState({ entries: [] });
  storage.remove('kazumi-logs');
}
