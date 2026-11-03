import { useCollectStore } from '@/stores/collect-store';
import { storage } from '@/services/storage';
import { parseBangumiItem } from '@/types/bangumi';
import {
  decodeSourceCollectFile,
  encodeSourceCollectFile,
} from '@/utils/source-collect-file';
const item = parseBangumiItem({ id: 1, name: 'local' }),
  clock = 1793145600123;
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(clock);
  useCollectStore.setState({ items: [], changes: {}, sourceChanges: null });
});
afterEach(() => {
  jest.useRealTimers();
  useCollectStore.setState({ items: [], changes: {}, sourceChanges: null });
});
test('local add/update/delete creates Source integer action records with monotonic second IDs, including backwards clocks', () => {
  const s = useCollectStore.getState();
  s.setCollectType(item, 1);
  s.setCollectType(item, 4);
  jest.setSystemTime(clock - 100000);
  s.removeCollect(1);
  expect(useCollectStore.getState().sourceChanges).toEqual([
    { id: 1793145600, bangumiID: 1, action: 1, type: 1, timestamp: 1793145600 },
    { id: 1793145601, bangumiID: 1, action: 2, type: 4, timestamp: 1793145600 },
    { id: 1793145602, bangumiID: 1, action: 3, type: 5, timestamp: 1793145500 },
  ]);
  expect(useCollectStore.getState().items).toEqual([]);
});
test('remote Bangumi mutations also enter the Source log while a WebDAV restore does not create another local change', () => {
  const s = useCollectStore.getState(),
    row = {
      bangumi: item,
      updatedAt: 100,
      sourceHiveDate: { utc: true, legacy: false },
      type: 2 as const,
    };
  s.applySourceMutation(row, 1);
  expect(useCollectStore.getState().sourceChanges?.[0]).toMatchObject({
    action: 1,
    type: 2,
    timestamp: 1793145600,
  });
  const changes = [{ id: 5, bangumiID: 1, action: 2, type: 2, timestamp: 4 }];
  s.restoreSourceCollect([row], changes);
  expect(useCollectStore.getState().sourceChanges).toEqual(changes);
  expect(
    decodeSourceCollectFile(
      encodeSourceCollectFile(useCollectStore.getState().items),
    )[0].sourceHiveDate,
  ).toEqual({ utc: true, legacy: false });
  s.setCollectType(item, 4);
  expect(useCollectStore.getState().items[0].sourceHiveDate).toBeUndefined();
  expect(useCollectStore.getState().sourceChanges).toHaveLength(2);
});
test('one-time old HTYF bootstrap retains known local rows and deletions, survives persistence, and is not repeated', () => {
  useCollectStore.setState({
    items: [{ bangumi: item, type: 1, updatedAt: 12345 }],
    changes: { '1': 12345, '2': 23000 },
    sourceChanges: null,
  });
  const log = useCollectStore.getState().ensureSourceChanges();
  expect(log.map(c => [c.bangumiID, c.action, c.timestamp])).toEqual([
    [1, 1, 12],
    [2, 3, 23],
  ]);
  expect(useCollectStore.getState().ensureSourceChanges()).toBe(log);
  expect(
    JSON.parse(storage.getString('kazumi-collect')!).state.sourceChanges,
  ).toEqual(log);
});
test('metadata/alias refresh does not fabricate a Source status event or change collection time', () => {
  const s = useCollectStore.getState();
  s.setCollectType(item, 1);
  const before = useCollectStore.getState(),
    events = before.sourceChanges;
  s.updateAliases(1, ['new']);
  s.updateSubject({
    ...useCollectStore.getState().items[0].bangumi,
    summary: 'updated',
  });
  expect(useCollectStore.getState().sourceChanges).toBe(events);
  expect(useCollectStore.getState().items[0].updatedAt).toBe(
    before.items[0].updatedAt,
  );
});
test('Source Hive key overflow rejects before mutating the local status and log', () => {
  useCollectStore.setState({
    sourceChanges: [
      { id: 0xffffffff, bangumiID: 1, action: 1, type: 1, timestamp: 1 },
    ],
  });
  const before = useCollectStore.getState();
  expect(() => before.setCollectType(item, 1)).toThrow('out of range');
  expect(useCollectStore.getState()).toBe(before);
});
