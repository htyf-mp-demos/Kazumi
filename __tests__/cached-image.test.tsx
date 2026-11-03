import React from 'react';
import Renderer from 'react-test-renderer';
import { Image } from 'react-native';
import { CachedImage } from '@/components/CachedImage';
import { cachedImage } from '@/services/image-cache';
jest.mock('@/services/image-cache', () => ({
  cachedImage: jest.fn(),
  cachedImageDataUri: jest.fn(),
  useImageCacheRevision: (selector: any) => selector({ revision: 0 }),
}));
it('does not mount an empty native image while a remote cache load is pending', async () => {
  let done!: (path: string) => void;
  jest.mocked(cachedImage).mockReturnValue(
    new Promise(resolve => {
      done = resolve;
    }),
  );
  const error = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CachedImage
        source={{ uri: 'https://images/a.jpg' }}
        style={{ width: 100, height: 160 }}
        onError={error}
      />,
    );
  });
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  expect(error).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    done('file:///cache/a.jpg');
  });
  expect(tree.root.findAllByType(Image)[0].props.source.uri).toBe(
    'file:///cache/a.jpg',
  );
  await Renderer.act(async () => tree.unmount());
});
it('ignores a stale cache completion after the image URL changes', async () => {
  let first!: (path: string) => void;
  let second!: (path: string) => void;
  jest
    .mocked(cachedImage)
    .mockReturnValueOnce(
      new Promise(resolve => {
        first = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise(resolve => {
        second = resolve;
      }),
    );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CachedImage source={{ uri: 'https://images/a.jpg' }} />,
    );
  });
  await Renderer.act(async () => {
    tree.update(<CachedImage source={{ uri: 'https://images/b.jpg' }} />);
    first('file:///old.jpg');
  });
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  await Renderer.act(async () => {
    second('file:///new.jpg');
  });
  expect(tree.root.findAllByType(Image)[0].props.source.uri).toBe(
    'file:///new.jpg',
  );
  await Renderer.act(async () => tree.unmount());
});
