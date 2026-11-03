import React, { useCallback } from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import {
  SourceSheetPager,
  useSheetPageFocus,
} from '@/components/SourceSheetPager';
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
it('gives only the visible focused page a vertical scroll registration, including image-preview cover/return', async () => {
  const registered = new Set<number>();
  function Page({ index }: { index: number }) {
    useSheetPageFocus(
      useCallback(() => {
        registered.add(index);
        return () => {
          registered.delete(index);
        };
      }, [index]),
    );
    return <View />;
  }
  const render = (active: boolean) => (
    <SourceSheetPager labels={['资料', '吐槽']} width={402} active={active}>
      {index => <Page index={index} />}
    </SourceSheetPager>
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(render(true));
  });
  expect([...registered]).toEqual([0]);
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '吐槽' })
      .find(node => typeof node.props.onPress === 'function')!
      .props.onPress(),
  );
  expect([...registered]).toEqual([1]);
  await Renderer.act(async () => tree.update(render(false)));
  expect([...registered]).toEqual([]);
  await Renderer.act(async () => tree.update(render(true)));
  expect([...registered]).toEqual([1]);
  await Renderer.act(async () => tree.unmount());
  expect([...registered]).toEqual([]);
});
