import React from 'react';
import Renderer from 'react-test-renderer';
import { useSubjectDetails } from '@/hooks/useSubjectDetails';
import { loadSubjectInterest } from '@/services/bangumi-account';
import { fetchPublicBangumiSubject } from '@/services/bangumi-api';
import { parseBangumiItem } from '@/types/bangumi';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';

jest.mock('@/services/bangumi-account', () => ({
  accountRequest: jest.fn(), loadSubjectInterest: jest.fn(),
}));
jest.mock('@/services/bangumi-api', () => ({
  fetchBangumiSubject: jest.fn(), fetchPublicBangumiSubject: jest.fn(),
}));
jest.mock('@/services/content-api', () => ({ subjectTab: jest.fn() }));

const item = parseBangumiItem({
  id: 42, name: '条目', summary: '已有简介', rating: { total: 10, count: Array(10).fill(1) },
});
const interest = { rate: 8, comment: '账号评论', tags: [], updatedAt: 1 };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
afterEach(() => {
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [] });
  jest.clearAllMocks();
});

it('shows public details while account interest loads separately', async () => {
  const pending = deferred<typeof interest | null>();
  jest.mocked(loadSubjectInterest).mockReturnValue(pending.promise);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'token');
  let current!: ReturnType<typeof useSubjectDetails>;
  function Probe() { current = useSubjectDetails(item, 'overview', true); return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    expect(current.item).toMatchObject({ id: 42, name: '条目' });
    expect(current.item.interest).toBeFalsy();
    expect(loadSubjectInterest).toHaveBeenCalledWith(42, 'token');
    await Renderer.act(async () => pending.resolve(interest));
    expect(current.item.interest).toMatchObject({ rate: 8, comment: '账号评论' });
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('does not overwrite a review edited while account interest is loading', async () => {
  const pending = deferred<typeof interest | null>();
  jest.mocked(loadSubjectInterest).mockReturnValue(pending.promise);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'token');
  let current!: ReturnType<typeof useSubjectDetails>;
  function Probe() { current = useSubjectDetails(item, 'overview', true); return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    await Renderer.act(async () => current.applyReview({ score: 9, comment: '新评论', tags: [] }));
    await Renderer.act(async () => pending.resolve(interest));
    expect(current.item.interest).toMatchObject({ rate: 9, comment: '新评论' });
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('preserves newly loaded account interest when public metadata finishes later', async () => {
  const account = deferred<typeof interest | null>();
  const metadata = deferred<typeof item>();
  jest.mocked(loadSubjectInterest).mockReturnValue(account.promise);
  jest.mocked(fetchPublicBangumiSubject).mockReturnValue(metadata.promise);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'token');
  let current!: ReturnType<typeof useSubjectDetails>;
  const partial = { ...item, summary: '' };
  function Probe() { current = useSubjectDetails(partial, 'overview', true); return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    await Renderer.act(async () => account.resolve(interest));
    expect(current.item.interest?.comment).toBe('账号评论');
    await Renderer.act(async () => metadata.resolve({ ...item, interest: null }));
    expect(current.item.interest?.comment).toBe('账号评论');
    expect(current.item.summary).toBe('已有简介');
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('ignores a delayed response after the account changes', async () => {
  const old = deferred<typeof interest | null>(), next = deferred<typeof interest | null>();
  jest.mocked(loadSubjectInterest).mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'old');
  let current!: ReturnType<typeof useSubjectDetails>;
  function Probe() { current = useSubjectDetails(item, 'overview', true); return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    await Renderer.act(async () => useSettingsStore.getState().set('bangumiAccessToken', 'new'));
    await Renderer.act(async () => old.resolve(interest));
    expect(current.item.interest).toBeFalsy();
    await Renderer.act(async () => next.resolve({ ...interest, comment: '新账号评论' }));
    expect(current.item.interest?.comment).toBe('新账号评论');
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('clears previously loaded account interest while a new account is loading', async () => {
  const old = deferred<typeof interest | null>(), next = deferred<typeof interest | null>();
  jest.mocked(loadSubjectInterest).mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  useSettingsStore.getState().set('bangumiAccessToken', 'old');
  useCollectStore.setState({ items: [{ bangumi: item, type: 1, updatedAt: 1 }] });
  let current!: ReturnType<typeof useSubjectDetails>;
  function Probe() { current = useSubjectDetails(item, 'overview', true); return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<Probe />); });
    await Renderer.act(async () => old.resolve(interest));
    expect(current.item.interest?.comment).toBe('账号评论');
    await Renderer.act(async () => useSettingsStore.getState().set('bangumiAccessToken', 'new'));
    expect(current.item.interest).toBeFalsy();
    expect(useCollectStore.getState().items[0].bangumi.interest?.comment).toBe('账号评论');
    await Renderer.act(async () => next.resolve({ ...interest, comment: '新账号评论' }));
    expect(current.item.interest?.comment).toBe('新账号评论');
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});
