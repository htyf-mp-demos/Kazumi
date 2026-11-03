import React from 'react';
import Renderer from 'react-test-renderer';
import { useCharacterDetails } from '@/hooks/useCharacterDetails';
import { contentRequest } from '@/services/content-api';
jest.mock('@/services/content-api', () => ({
  ...jest.requireActual('@/services/content-api'),
  contentRequest: jest.fn(),
}));
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => {
    resolve = yes;
  });
  return { promise, resolve };
}
it('loads metadata and comments independently and retries only the failed resource', async () => {
  const metadata = deferred<unknown>();
  jest
    .mocked(contentRequest)
    .mockImplementation(path =>
      path.endsWith('/comments')
        ? Promise.reject(Error('offline'))
        : metadata.promise,
    );
  let latest!: ReturnType<typeof useCharacterDetails>;
  function Probe() {
    latest = useCharacterDetails(1);
    return null;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  expect(latest.character).toBeNull();
  expect(latest.commentsPhase).toBe('error');
  await Renderer.act(async () =>
    metadata.resolve({ id: 1, name: '角色', summary: '资料仍然成功' }),
  );
  expect(latest.character?.summary).toBe('资料仍然成功');
  jest
    .mocked(contentRequest)
    .mockResolvedValueOnce([
      { user: { id: 2 }, replies: [], content: '重试成功' },
    ]);
  await Renderer.act(async () => latest.loadComments());
  expect(latest.commentsPhase).toBe('loaded');
  expect(latest.comments[0].content).toBe('重试成功');
  expect(contentRequest).toHaveBeenCalledTimes(3);
  await Renderer.act(async () => tree.unmount());
});
it('ignores retired route results and completion after closing the sheet', async () => {
  jest.mocked(contentRequest).mockReset();
  const old = deferred<unknown>(),
    closing = deferred<unknown>();
  jest
    .mocked(contentRequest)
    .mockImplementation(path =>
      path.endsWith('/comments')
        ? Promise.resolve([])
        : path === '/p1/characters/1'
          ? old.promise
          : Promise.resolve({ id: 2, name: '新角色' }),
    );
  let latest!: ReturnType<typeof useCharacterDetails>,
    renders = 0;
  function Probe({ id }: { id: number }) {
    renders++;
    latest = useCharacterDetails(id);
    return null;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe id={1} />);
  });
  await Renderer.act(async () => tree.update(<Probe id={2} />));
  await Renderer.act(async () => old.resolve({ id: 1, name: '迟到旧结果' }));
  expect(latest.character?.id).toBe(2);
  jest.mocked(contentRequest).mockReturnValueOnce(closing.promise);
  let request!: Promise<void>;
  await Renderer.act(async () => {
    request = latest.loadCharacter();
  });
  await Renderer.act(async () => tree.unmount());
  const before = renders;
  await Renderer.act(async () => {
    closing.resolve({ id: 2, name: '关闭后结果' });
    await request;
  });
  expect(renders).toBe(before);
});
