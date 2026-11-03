import { storage } from '@/services/storage';
import { useSettingsStore } from '@/stores/settings-store';
import {
  SourceHistoryJournal,
  sourceHistoryFiles,
  sourceHistoryKeys,
} from '@/services/source-history-journal';
import {
  sourceHistoryFromJson,
  decodeSourceHistoryEvents,
  encodeSourceHistoryEvents,
} from '@/utils/source-history-sync';
import {
  historyFiles,
  historyFileText,
  historyNativeFs,
  putHistoryFile,
} from '../test-support/history-file-system';
jest.mock(
  '@dr.pogodin/react-native-fs',
  () => require('../test-support/history-file-system').historyNativeFs,
);
const h = () =>
  sourceHistoryFromJson({
    bangumiItem: { id: 7, type: 2 },
    adapterName: '源',
    lastWatchEpisode: 1,
    lastWatchTime: 100,
    progresses: {},
    lastSrc: 'https://example.test',
  });
const journal = () =>
  new SourceHistoryJournal(
    sourceHistoryFiles,
    '/journal',
    storage,
    async n => Uint8Array.from({ length: n }, (_, i) => i + 1),
    () => 100n,
  );
beforeEach(() => {
  historyFiles.clear();
  for (const key of Object.values(sourceHistoryKeys)) storage.remove(key);
  useSettingsStore.getState().reset();
});
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('UUID and sequence persist across instances; two progress/watch events append with one timestamp', async () => {
  const a = journal();
  const ids = await Promise.all([a.getDeviceId(), a.getDeviceId()]);
  expect(ids).toEqual([
    '01020304-0506-4708-890a-0b0c0d0e0f10',
    '01020304-0506-4708-890a-0b0c0d0e0f10',
  ]);
  await a.appendProgress(h(), 1n, 2n, 321n);
  await journal().appendDelete(h());
  const events = decodeSourceHistoryEvents(historyFileText(a.active));
  expect(events.map(e => [e.seq, e.op, e.updatedAt])).toEqual([
    [1n, 'upsertProgress', 100n],
    [2n, 'upsertWatchState', 100n],
    [3n, 'deleteHistory', 100n],
  ]);
  expect(events[0].lastSrc).toBeUndefined();
  expect(events[1].lastSrc).toBe('https://example.test');
});
test('failed file writes consume sequence IDs and later retries do not reuse them', async () => {
  const a = journal();
  historyNativeFs.appendFile.mockRejectedValueOnce(Error('disk full'));
  await expect(a.appendProgress(h(), 1n, 0n, 1n)).rejects.toThrow('disk full');
  await a.appendProgress(h(), 1n, 0n, 2n);
  expect(
    decodeSourceHistoryEvents(historyFileText(a.active)).map(e => e.seq),
  ).toEqual([3n, 4n]);
});
test('rotation captures only old pending files; concurrent new active logs survive checkpoint retirement', async () => {
  const a = journal();
  await a.appendProgress(h(), 1n, 0n, 1n);
  const batch = await a.prepareLocalLogs('/run', true);
  expect(batch.shouldCheckpoint).toBe(true);
  expect(batch.files).toHaveLength(1);
  expect(await sourceHistoryFiles.exists(a.active)).toBe(false);
  await a.appendProgress(h(), 2n, 1n, 2n);
  const fresh = historyFileText(a.active);
  await a.completeCheckpoint(batch);
  expect(historyFileText(a.active)).toBe(fresh);
  expect(await sourceHistoryFiles.exists(batch.files[0])).toBe(false);
});
test('a noncheckpoint batch is a stable copy and the threshold comparison is strictly greater', async () => {
  const a = journal();
  await a.appendClear();
  const batch = await a.prepareLocalLogs('/run', false),
    old = historyFileText(batch.files[0]);
  await a.appendDelete(h());
  expect(historyFileText(batch.files[0])).toBe(old);
  expect(batch.shouldCheckpoint).toBe(false);
  putHistoryFile(a.active, ' '.repeat(1024 * 1024));
  expect((await a.prepareLocalLogs('/exact', false)).shouldCheckpoint).toBe(
    false,
  );
  putHistoryFile(a.active, ' '.repeat(1024 * 1024 + 1));
  expect((await a.prepareLocalLogs('/over', false)).shouldCheckpoint).toBe(
    true,
  );
});
test('sanitizes interrupted/invalid local lines and retains originals pending when iOS cannot overwrite a rename destination', async () => {
  const a = journal();
  await a.appendClear();
  const valid = historyFileText(a.active);
  putHistoryFile(
    a.active,
    valid + '{incomplete\r\n' + JSON.stringify({ op: 'upsertProgress' }) + '\n',
  );
  await sourceHistoryFiles.mkdir('/run');
  const upload = await a.copyActiveLogForUpload('/run');
  expect(historyFileText(upload!)).toBe(valid);
  expect(historyFileText(a.active)).toBe(valid);
  const batch = await a.prepareLocalLogs('/next', false);
  expect(batch.shouldCheckpoint).toBe(true);
  expect(batch.files).toHaveLength(2);
});
test('strict remote parsing is atomic while local parsing salvages valid lines', async () => {
  const a = journal();
  await a.appendClear();
  const events = decodeSourceHistoryEvents(historyFileText(a.active)),
    valid = encodeSourceHistoryEvents(events);
  putHistoryFile('/bad', valid + '{truncated');
  const { emptySourceHistorySnapshot } = require('@/utils/source-history-sync');
  const initial = emptySourceHistorySnapshot(0n);
  await expect(a.mergeFiles(initial, ['/bad'], [])).rejects.toThrow();
  expect(initial.clearVersion).toBeUndefined();
  expect((await a.mergeFiles(initial, ['/bad'], [], true)).clearVersion).toBe(
    '0000000000000100|01020304-0506-4708-890a-0b0c0d0e0f10:1',
  );
});
test('streams split multibyte characters, BOM and CRLF without retaining the whole file as lines', async () => {
  const a = journal(),
    text = '汉'.repeat(40000);
  putHistoryFile('/large', '\ufeff' + text + '\r\nsecond\rthird\nlast');
  const lines: string[] = [];
  await a.forEachLine('/large', false, line => {
    lines.push(line);
  });
  expect(lines).toEqual([text, 'second', 'third', 'last']);
  expect(
    historyNativeFs.read.mock.calls.every(([, length]) => length <= 65536),
  ).toBe(true);
});
test('automatic append reads both Source enable flags and catches logging failures after a local commit', async () => {
  const a = journal(),
    action = jest.fn(async () => {
      throw Error('write failed');
    });
  await a.appendSafely(action);
  expect(action).not.toHaveBeenCalled();
  useSettingsStore.getState().set('webDavEnable', true);
  await a.appendSafely(action);
  expect(action).not.toHaveBeenCalled();
  useSettingsStore.getState().set('webDavEnableHistory', true);
  await expect(a.appendSafely(action)).resolves.toBeUndefined();
  await a.settleWrites();
  expect(action).toHaveBeenCalledTimes(1);
});
