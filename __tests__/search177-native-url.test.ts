import { fetchSourceSearchPage } from '@/services/bangumi-api';
import { SourceSearchSession } from '@/services/source-search-session';
import { publicBangumiRequestUrl } from '@/services/bangumi-public-route';
import { useSettingsStore } from '@/stores/settings-store';
import type { SourceSearchSnapshot } from '@/services/source-search-session';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const captured = require('../test-support/source-search167/official-search.json');
// Execute the pinned React Native implementation, whose hostname is getter-only.
const NativeURL = jest.requireActual('react-native/Libraries/Blob/URL').URL;
const originalURL = globalThis.URL;
const originalFetch = globalThis.fetch;
beforeEach(() => {
  useSettingsStore.getState().reset();
  globalThis.URL = NativeURL;
});
afterEach(() => {
  globalThis.URL = originalURL;
  globalThis.fetch = originalFetch;
  useSettingsStore.getState().reset();
});
test('default homepage search returns cards through the actual RN URL implementation', async () => {
  const request = jest.fn(async (url: RequestInfo | URL) => {
    const rejected = String(url).startsWith('https://api.kazumi.fyi/');
    return {
      ok: !rejected,
      status: rejected ? 401 : 200,
      json: async () =>
        rejected ? { error: 'invalid request signature' } : captured,
    } as Response;
  });
  globalThis.fetch = request;
  const snapshots: SourceSearchSnapshot[] = [];
  const session = new SourceSearchSession({
    page: fetchSourceSearchPage,
    subject: async () => null,
    history: async () => {},
    publish: state => snapshots.push(state),
  });
  await session.search('海贼王', 'init');
  expect(snapshots.at(-1)?.items).toHaveLength(20);
  expect(snapshots.at(-1)).toMatchObject({ failed: false, loading: false });
  expect(request).toHaveBeenCalledWith(
    'https://api.bgm.tv/v0/search/subjects?limit=20&offset=0',
    expect.objectContaining({ method: 'POST' }),
  );
});
test('public comments route also works without a writable native URL hostname', () => {
  expect(
    publicBangumiRequestUrl(
      'https://api.kazumi.fyi/p1/subjects/10380/comments?limit=20',
    ),
  ).toBe('https://next.bgm.tv/p1/subjects/10380/comments?limit=20');
});
