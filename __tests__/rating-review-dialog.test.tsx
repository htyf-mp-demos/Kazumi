import React from 'react';
import Renderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import { RatingReviewDialog } from '@/components/RatingReviewDialog';
import { PageOverlayHost } from '@/components/PageOverlay';
import { parseBangumiItem } from '@/types/bangumi';
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ addListener: () => () => {} }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
const item = parseBangumiItem({
  id: 42,
  name: '本地测试条目',
  tags: [{ name: '动画' }],
});
function press(tree: Renderer.ReactTestRenderer, label: string) {
  const node = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(value => typeof value.props.onPress === 'function');
  if (!node) throw Error(`Missing ${label}`);
  node.props.onPress();
}
function field(tree: Renderer.ReactTestRenderer) {
  return tree.root
    .findAllByType(TextInput)
    .find(node => node.props.accessibilityLabel === '吐槽')!;
}
it('closes an untouched default score immediately and confirms only a real edit', async () => {
  const close = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <RatingReviewDialog item={item} onClose={close} onSubmit={jest.fn()} />
        <PageOverlayHost />
      </>,
    );
  });
  await Renderer.act(async () => press(tree, '关闭'));
  expect(close).toHaveBeenCalledTimes(1);
  await Renderer.act(async () =>
    field(tree).props.onChangeText('未保存的吐槽'),
  );
  await Renderer.act(async () => press(tree, '关闭'));
  expect(close).toHaveBeenCalledTimes(1);
  expect(
    tree.root.findAllByProps({ children: '放弃编辑？' }).length,
  ).toBeGreaterThan(0);
  await Renderer.act(async () => press(tree, '继续编辑'));
  expect(field(tree).props.value).toBe('未保存的吐槽');
  await Renderer.act(async () => press(tree, '关闭'));
  await Renderer.act(async () => press(tree, '放弃编辑'));
  expect(close).toHaveBeenCalledTimes(2);
  await Renderer.act(async () => tree.unmount());
});
it('locks duplicate submission and closing, then retains the draft and exposes retry after failure', async () => {
  let resolve!: (value: boolean) => void;
  const pending = new Promise<boolean>(done => {
      resolve = done;
    }),
    submit = jest.fn(() => pending),
    close = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <RatingReviewDialog item={item} onClose={close} onSubmit={submit} />
        <PageOverlayHost />
      </>,
    );
  });
  await Renderer.act(async () =>
    field(tree).props.onChangeText(' 重试时保留内容 '),
  );
  await Renderer.act(async () => {
    press(tree, '发表');
    press(tree, '发表');
  });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({
    score: 5,
    comment: '重试时保留内容',
    tags: [],
  });
  expect(field(tree).props.editable).toBe(false);
  expect(
    tree.root
      .findAllByProps({ accessibilityLabel: '关闭' })
      .some(node => node.props.disabled === true),
  ).toBe(true);
  await Renderer.act(async () => {
    resolve(false);
    await pending;
  });
  expect(field(tree).props.value).toBe(' 重试时保留内容 ');
  expect(field(tree).props.editable).toBe(true);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: '重试' }).length,
  ).toBeGreaterThan(0);
  expect(close).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.unmount());
});
