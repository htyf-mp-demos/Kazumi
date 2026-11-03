import { SubjectSession } from '@/services/subject-session';
import { parseBangumiItem } from '@/types/bangumi';
const item = () =>
  parseBangumiItem({
    id: 1,
    name: '列表标题',
    summary: '已有简介',
    rating: { total: 10, count: Array(10).fill(1) },
  });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => {
    resolve = yes;
  });
  return { promise, resolve };
}
it('keeps independent lazy requests and caches late results after another tab is selected', async () => {
  const characters = deferred<any[]>(),
    staff = deferred<any[]>();
  const fetchTab = jest
      .fn()
      .mockReturnValueOnce(characters.promise)
      .mockReturnValueOnce(staff.promise),
    publish = jest.fn();
  const session = new SubjectSession(item(), publish, {
    fetchSubject: jest.fn(),
    fetchTab,
  });
  await session.start();
  const first = session.ensure('characters'),
    second = session.ensure('persons');
  expect(session.ensure('characters')).toBe(first);
  staff.resolve([{ person: { id: 8 } }]);
  await second;
  characters.resolve([{ id: 5 }]);
  await first;
  expect(session.state.tabs.characters.rows).toEqual([{ id: 5 }]);
  expect(session.state.tabs.persons.rows).toEqual([{ person: { id: 8 } }]);
  await session.ensure('characters');
  expect(fetchTab).toHaveBeenCalledTimes(2);
});
it('does not automatically retry a failed tab and keeps comment offsets independent of other tabs', async () => {
  const fetchTab = jest
    .fn()
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce([{ id: 1 }, { id: 2 }])
    .mockResolvedValueOnce([{ id: 3 }]);
  const session = new SubjectSession(item(), jest.fn(), {
    fetchSubject: jest.fn(),
    fetchTab,
  });
  await session.ensure('characters');
  await session.ensure('characters');
  expect(fetchTab).toHaveBeenCalledTimes(1);
  await session.load('comments');
  await session.load('comments', true);
  expect(fetchTab.mock.calls.slice(1).map(call => call.slice(1))).toEqual([
    ['comments', 0],
    ['comments', 2],
  ]);
  expect(session.state.tabs.comments.rows).toEqual([
    { id: 1 },
    { id: 2 },
    { id: 3 },
  ]);
  expect(session.state.tabs.characters.phase).toBe('error');
});
it('keeps metadata skeleton for 600ms on failure and never reloads complete initial metadata', async () => {
  jest.useFakeTimers();
  const fetchSubject = jest.fn().mockRejectedValue(Error('offline')),
    onMetadataError = jest.fn();
  const session = new SubjectSession({ ...item(), summary: '' }, jest.fn(), {
    fetchSubject,
    fetchTab: jest.fn(),
    onMetadataError,
  });
  const pending = session.start();
  await Promise.resolve();
  await Promise.resolve();
  await jest.advanceTimersByTimeAsync(599);
  expect(session.state.metadataLoading).toBe(true);
  await jest.advanceTimersByTimeAsync(1);
  await pending;
  expect(session.state.metadataLoading).toBe(false);
  expect(onMetadataError).toHaveBeenCalledTimes(1);
  const cachedFetch = jest.fn();
  await new SubjectSession(item(), jest.fn(), {
    fetchSubject: cachedFetch,
    fetchTab: jest.fn(),
  }).start();
  expect(cachedFetch).not.toHaveBeenCalled();
  jest.useRealTimers();
});
it('ignores disposed requests instead of writing into a new subject view', async () => {
  const characters = deferred<any[]>(),
    publish = jest.fn();
  const session = new SubjectSession(item(), publish, {
    fetchSubject: jest.fn(),
    fetchTab: () => characters.promise,
  });
  const pending = session.ensure('characters');
  await Promise.resolve();
  session.dispose();
  const count = publish.mock.calls.length;
  characters.resolve([{ id: 9 }]);
  await pending;
  expect(publish).toHaveBeenCalledTimes(count);
});
