import React from 'react';
import Renderer from 'react-test-renderer';
import { SubjectLinkScreen } from '@/screens/SubjectLinkScreen';
import { useSettingsStore } from '@/stores/settings-store';

const mockReplace = jest.fn();
const mockNav = { replace: mockReplace };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { id: '42' } }),
}));
jest.mock('@/components/Ui', () => ({
  Page: ({ children }: { children: React.ReactNode }) => children,
  Section: ({ children }: { children: React.ReactNode }) => children,
  Action: () => null,
  Body: () => null,
}));

it('opens the public detail page when account lookup returns 401', async () => {
  const oldFetch = globalThis.fetch;
  useSettingsStore.getState().set('bangumiAccessToken', 'unit-test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  globalThis.fetch = jest.fn(async (input: unknown) => {
    const publicSubject = String(input).includes('/p1/subjects/42');
    return {
      ok: publicSubject, status: publicSubject ? 200 : 401,
      json: async () => publicSubject ? { id: 42, name: '条目' } : {},
    } as Response;
  });
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SubjectLinkScreen />); });
    expect(mockReplace).toHaveBeenCalledWith('Info', {
      bangumi: expect.objectContaining({ id: 42, name: '条目' }),
      loadAccountInterest: true,
    });
  } finally {
    await Renderer.act(async () => tree?.unmount());
    globalThis.fetch = oldFetch;
    useSettingsStore.getState().reset();
    mockReplace.mockClear();
  }
});

it('opens as soon as public data arrives without waiting for the account API', async () => {
  const oldFetch = globalThis.fetch;
  useSettingsStore.getState().set('bangumiAccessToken', 'unit-test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  const fetcher = jest.fn(async (input: unknown) => {
    if (!String(input).includes('/p1/subjects/42')) return new Promise<Response>(() => {});
    return { ok: true, status: 200, json: async () => ({ id: 42, name: '条目' }) } as Response;
  });
  globalThis.fetch = fetcher;
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<SubjectLinkScreen />); });
    expect(mockReplace).toHaveBeenCalledWith('Info', {
      bangumi: expect.objectContaining({ id: 42 }), loadAccountInterest: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    globalThis.fetch = oldFetch;
    useSettingsStore.getState().reset();
    mockReplace.mockClear();
  }
});
