import * as FS from '@dr.pogodin/react-native-fs';
import {
  formatLogEntry,
  persistsLog,
  type LogEntry,
} from '@/services/log-format';

const directory = `${FS.DocumentDirectoryPath}/kazumi-htyf/${require('../../app.json').htyf.appid}/logs`;
export const LOG_FILE_PATH = `${directory}/kazumi_logs.log`;
let sequence: Promise<void> = Promise.resolve();

function queued<T>(work: () => Promise<T>): Promise<T> {
  const result = sequence.then(work);
  sequence = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function ensureFile(legacy: LogEntry[]) {
  if (await FS.exists(LOG_FILE_PATH)) return;
  await FS.mkdir(directory, { NSURLIsExcludedFromBackupKey: true });
  const previous = [...legacy]
    .filter(entry => persistsLog(entry.level))
    .sort((a, b) => a.at - b.at)
    .map(formatLogEntry);
  await FS.writeFile(
    LOG_FILE_PATH,
    previous.length ? previous.join('\n') + '\n' : '',
    'utf8',
  );
}

export function appendLogEntry(entry: LogEntry, legacy: LogEntry[]) {
  return queued(async () => {
    await ensureFile(legacy);
    await FS.appendFile(LOG_FILE_PATH, formatLogEntry(entry) + '\n', 'utf8');
  });
}

export function readLogFile(legacy: LogEntry[] = []) {
  return queued(async () => {
    if (!(await FS.exists(LOG_FILE_PATH))) {
      if (!legacy.some(entry => persistsLog(entry.level)))
        return { exists: false, content: '' };
      await ensureFile(legacy);
    }
    return { exists: true, content: await FS.readFile(LOG_FILE_PATH, 'utf8') };
  });
}

export function clearLogFile() {
  return queued(async () => {
    await FS.mkdir(directory, { NSURLIsExcludedFromBackupKey: true });
    await FS.writeFile(LOG_FILE_PATH, '', 'utf8');
  });
}
