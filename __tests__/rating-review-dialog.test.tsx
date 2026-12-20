import jssdk from '@htyf-mp/js-sdk';
import { scoreLabels } from '@/utils/rating-review';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  Keyboard,
  TextInput,
  type KeyboardEvent,
} from 'react-native';
import {
  RatingReviewDialog,
  showRatingReviewDialog,
} from '@/components/RatingReviewDialog';
import { PageOverlayHost } from '@/components/PageOverlay';
import { parseBangumiItem } from '@/types/bangumi';
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: { triggerHaptic: jest.fn() },
}));
const mockAddNavigationListener = jest.fn((_name: string, _listener: (event: { preventDefault: () => void }) => void) => () => {});
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
  useNavigation: () => ({ addListener: mockAddNavigationListener }),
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
  const editorLayer = () => tree.root.findAllByProps({ testID: 'rating-review-editor-layer' })[0]!;
  expect(editorLayer().props).toMatchObject({
    pointerEvents: 'none',
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
  const confirmation = tree.root
    .findAllByProps({ accessibilityViewIsModal: true })
    .filter(node => typeof node.type === 'string')
    .at(-1)!;
  await Renderer.act(async () => { confirmation.props.onAccessibilityEscape(); });
  expect(tree.root.findAllByProps({ children: '放弃编辑？' })).toHaveLength(0);
  expect(close).toHaveBeenCalledTimes(1);
  expect(editorLayer().props).toMatchObject({
    pointerEvents: 'box-none',
    accessibilityElementsHidden: false,
    importantForAccessibility: 'auto',
  });
  expect(field(tree).props.value).toBe('未保存的吐槽');
  await Renderer.act(async () => press(tree, '关闭'));
  const beforeRemove = mockAddNavigationListener.mock.calls.at(-1)![1];
  const preventDefault = jest.fn();
  await Renderer.act(async () => { beforeRemove({ preventDefault }); });
  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByProps({ children: '放弃编辑？' })).toHaveLength(0);
  expect(field(tree).props.value).toBe('未保存的吐槽');
  await Renderer.act(async () => press(tree, '关闭'));
  await Renderer.act(async () => press(tree, '放弃编辑'));
  expect(close).toHaveBeenCalledTimes(2);
  await Renderer.act(async () => tree.unmount());
});
it('uses the selection haptic only when the rating changes', async () => {
  const feedback = jest.spyOn(jssdk, 'triggerHaptic').mockImplementation(() => {});
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <>
          <RatingReviewDialog item={item} onClose={jest.fn()} onSubmit={jest.fn()} />
          <PageOverlayHost />
        </>,
      );
    });
    const score = `6 分，${scoreLabels[6]}`;
    await Renderer.act(async () => press(tree, score));
    await Renderer.act(async () => press(tree, score));
    await Renderer.act(async () => press(tree, '清除评分'));
    expect(feedback.mock.calls).toEqual([['selection'], ['selection']]);
  } finally {
    if (tree) await Renderer.act(async () => tree.unmount());
    feedback.mockRestore();
  }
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
  await Renderer.act(async () => press(tree, '动画'));
  const removal = () => tree.root.findAllByProps({ accessibilityLabel: '移除标签 动画' });
  expect(removal().some(node => typeof node.props.onPress === 'function')).toBe(true);
  await Renderer.act(async () => {
    press(tree, '发表');
    press(tree, '发表');
  });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({
    score: 5,
    comment: '重试时保留内容',
    tags: ['动画'],
  });
  expect(removal()).toHaveLength(0);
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
  await Renderer.act(async () => press(tree, '移除标签 动画'));
  expect(removal()).toHaveLength(0);
  await Renderer.act(async () => tree.unmount());
});

jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);

let mockDragEnabled: boolean | undefined;
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: (config: { enabled: boolean }) => {
    mockDragEnabled = config.enabled;
    return config;
  },
}));

it('opens compact review on the root sheet, preserves the draft and hides the header only for a short keyboard viewport', async () => {
  const frame = { width: 402, height: 600, scale: 3, fontScale: 1 };
  Dimensions.set({ window: frame, screen: frame });
  const callbacks = new Map<string, (event: KeyboardEvent) => void>();
  const subscribe = Keyboard.addListener.bind(Keyboard);
  const keyboard = jest.spyOn(Keyboard, 'addListener').mockImplementation((type, callback) => {
    callbacks.set(type, callback);
    return subscribe(type, callback);
  });
  const pending = showRatingReviewDialog(item, async () => true);
  const entry = sourceDialogRoutes.current!;
  let tree!: Renderer.ReactTestRenderer;
  try {
    expect(entry.animationStyle?.forwardMs).toBe(250);
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceDialogRouteContext.Provider
          value={{
            id: entry.id,
            progress: { value: 1 } as never,
            isCurrent: true,
            reversing: false,
          }}
        >
          {entry.content}
        </SourceDialogRouteContext.Provider>,
      );
    });
    expect(mockDragEnabled).toBe(false);
    expect(
      tree.root.findAllByProps({ testID: 'source-route-sheet-surface' }),
    ).not.toHaveLength(0);
    const input = field(tree);
    await Renderer.act(async () => input.props.onChangeText('草稿'));
    await Renderer.act(async () =>
      callbacks.get('keyboardDidShow')?.({
        endCoordinates: { screenX: 0, screenY: 290, height: 310, width: 402 },
      } as KeyboardEvent),
    );
    const header = () =>
      tree.root.findAllByProps({ accessibilityRole: 'header' });
    expect(header()).toHaveLength(0);
    expect(field(tree)).toBe(input);
    expect(field(tree).props.value).toBe('草稿');
    await Renderer.act(async () =>
      callbacks.get('keyboardDidHide')?.({} as KeyboardEvent),
    );
    expect(header().length).toBeGreaterThan(0);
    await Renderer.act(async () => {
      sourceDialogRoutes.back();
    });
    expect(
      tree.root.findAllByProps({ children: '放弃编辑？' }).length,
    ).toBeGreaterThan(0);
    await Renderer.act(async () => {
      sourceDialogRoutes.back();
    });
    expect(tree.root.findAllByProps({ children: '放弃编辑？' })).toHaveLength(
      0,
    );
    expect(field(tree).props.value).toBe('草稿');
  } finally {
    await Renderer.act(async () => tree?.unmount());
    sourceDialogRoutes.navigationDisposed(entry.id);
    await pending;
    keyboard.mockRestore();
  }
});
