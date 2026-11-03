import {
  SourceSearchSession,
  type SourceSearchPage,
  type SourceSearchSnapshot,
} from '@/services/source-search-session';
import { parseBangumiItem } from '@/types/bangumi';
const item = (id: number) => parseBangumiItem({ id, name_cn: String(id) });
const deferred = <T>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
};
function setup(onError?: (stage: 'history' | 'subject' | 'page', error: unknown) => void) {
  const page = jest.fn<Promise<SourceSearchPage | null>, any[]>();
  const subject = jest.fn(async (_id: string) => item(0));
  const history = jest.fn(async (_q: string) => {});
  const published: SourceSearchSnapshot[] = [];
  const session = new SourceSearchSession({
    page,
    subject,
    history,
    publish: state => published.push(state),
    onError,
  });
  return { page, subject, history, published, session };
}
test('raw count advances paging; duplicate/filtered full pages continue at most three times', async () => {
  const t = setup();
  t.page
    .mockResolvedValueOnce({ items: [], rawCount: 20 })
    .mockResolvedValueOnce({ items: [item(1), item(1)], rawCount: 20 });
  await t.session.search('名称', 'init');
  expect(t.page.mock.calls.map(c => c[1])).toEqual([0, 20]);
  expect(t.session.snapshot()).toMatchObject({
    offset: 40,
    more: true,
    items: [item(1)],
  });
  t.page.mockResolvedValue({ items: [item(1)], rawCount: 20 });
  await t.session.search('名称');
  expect(t.page.mock.calls.slice(2).map(c => c[1])).toEqual([40, 60, 80]);
  expect(t.session.snapshot()).toMatchObject({
    offset: 100,
    more: true,
    loading: false,
    failed: false,
  });
  t.page.mockResolvedValueOnce({ items: [item(2)], rawCount: 3 });
  await t.session.search('名称');
  expect(t.session.snapshot()).toMatchObject({
    offset: 103,
    more: false,
    items: [item(1), item(2)],
  });
  const calls = t.page.mock.calls.length;
  await t.session.search('名称');
  expect(t.page).toHaveBeenCalledTimes(calls);
  expect(t.history).toHaveBeenCalledTimes(1);
  expect(t.published[0].items).toEqual([]); // immutable earlier snapshot
});
test('stale data/completion cannot overwrite a newer init; concurrent add is ignored', async () => {
  const t = setup(),
    old = deferred<SourceSearchPage | null>(),
    current = deferred<SourceSearchPage | null>();
  t.page.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  const first = t.session.search('旧', 'init');
  await Promise.resolve();
  const second = t.session.search('新', 'init');
  await Promise.resolve();
  await t.session.search('新');
  expect(t.page).toHaveBeenCalledTimes(2);
  old.resolve({ items: [item(1)], rawCount: 20 });
  await first;
  expect(t.session.snapshot()).toMatchObject({
    loading: true,
    items: [],
    offset: 0,
  });
  current.resolve({ items: [item(2)], rawCount: 1 });
  await second;
  expect(t.session.snapshot()).toMatchObject({
    loading: false,
    items: [item(2)],
    offset: 1,
    more: false,
  });
});
test('zero is an ID lookup; failures and all-filtered pages retain Source more/failed distinction', async () => {
  const t = setup();
  await t.session.search('id:000', 'init');
  expect(t.subject).toHaveBeenCalledWith('0');
  expect(t.page).not.toHaveBeenCalled();
  expect(t.session.snapshot()).toMatchObject({
    more: false,
    failed: false,
    items: [item(0)],
  });
  t.page.mockResolvedValueOnce(null);
  await t.session.search('failed', 'init');
  expect(t.session.snapshot()).toMatchObject({
    more: true,
    failed: true,
    offset: 0,
  });
  t.page.mockResolvedValue({ items: [], rawCount: 20 });
  await t.session.search('filtered', 'init');
  expect(t.session.snapshot()).toMatchObject({
    more: true,
    failed: false,
    offset: 60,
  });
  t.page.mockResolvedValueOnce({ items: [], rawCount: 0 });
  await t.session.search('filtered');
  expect(t.session.snapshot()).toMatchObject({
    more: false,
    failed: true,
    offset: 60,
  });
});
test('dispose and superseded asynchronous history prevent later publication/requests', async () => {
  const t = setup(),
    history = deferred<void>();
  t.history.mockReturnValue(history.promise);
  const pending = t.session.search('迟到', 'init');
  const count = t.published.length;
  t.session.dispose();
  history.resolve();
  await pending;
  expect(t.page).not.toHaveBeenCalled();
  expect(t.published).toHaveLength(count);
});

test('continues searching if persisting search history fails', async () => {
  const t = setup();
  t.history.mockRejectedValueOnce(Error('storage unavailable'));
  t.page.mockResolvedValueOnce({ items: [item(42)], rawCount: 1 });
  await t.session.search('番剧', 'init');
  expect(t.page).toHaveBeenCalledTimes(1);
  expect(t.session.snapshot()).toMatchObject({
    items: [item(42)], loading: false, failed: false, more: false,
  });
});

test('turns a rejected page request into a retryable failure without retaining loading', async () => {
  const t = setup();
  t.page.mockRejectedValueOnce(Error('network unavailable'));
  await t.session.search('番剧', 'init');
  expect(t.session.snapshot()).toMatchObject({
    items: [], loading: false, failed: true, more: true, offset: 0,
  });
  t.page.mockResolvedValueOnce({ items: [item(42)], rawCount: 1 });
  await t.session.search('番剧');
  expect(t.session.snapshot()).toMatchObject({ items: [item(42)], loading: false, failed: false });
});

test('turns a rejected ID lookup into a finished failure state', async () => {
  const t = setup();
  t.subject.mockRejectedValueOnce(Error('network unavailable'));
  await t.session.search('id:42', 'init');
  expect(t.session.snapshot()).toMatchObject({ items: [], loading: false, failed: true, more: false });
});

test('still completes search when error reporting uses the same unavailable storage', async () => {
  const report = jest.fn(() => { throw Error('logging failed'); });
  const t = setup(report);
  t.history.mockRejectedValueOnce(Error('storage unavailable'));
  t.page.mockResolvedValueOnce({ items: [item(42)], rawCount: 1 });
  await t.session.search('番剧', 'init');
  expect(report).toHaveBeenCalledWith('history', expect.any(Error));
  expect(t.session.snapshot()).toMatchObject({ items: [item(42)], loading: false, failed: false });
});

test('ignores a late rejection from an older query without reporting or replacing the new result', async () => {
  const report = jest.fn(), t = setup(report);
  let rejectOld!: (error: Error) => void;
  t.page.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectOld = reject; }))
    .mockResolvedValueOnce({ items: [item(42)], rawCount: 1 });
  const old = t.session.search('旧', 'init');
  await Promise.resolve();
  await t.session.search('新', 'init');
  rejectOld(Error('late network error'));
  await old;
  expect(report).not.toHaveBeenCalled();
  expect(t.session.snapshot()).toMatchObject({ items: [item(42)], loading: false, failed: false });
});
