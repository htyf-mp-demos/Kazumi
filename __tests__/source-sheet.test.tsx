import React from 'react';
import Renderer from 'react-test-renderer';
import { BackHandler } from 'react-native';
import {
  SourceAdaptiveSheet,
  SourcePickerSheet,
} from '@/components/SourcePickerSheet';
const mockPresent = jest.fn(),
  mockDismiss = jest.fn();
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react'),
    { View } = require('react-native');
  return {
    BottomSheetModal: React.forwardRef((props: any, ref: any) => {
      React.useImperativeHandle(ref, () => ({
        present: mockPresent,
        dismiss: mockDismiss,
      }));
      return (
        <View testID="sheet" {...props}>
          {props.children}
        </View>
      );
    }),
    BottomSheetBackdrop: () => null,
  };
});
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  useAnimatedStyle: (style: () => object) => style(),
  withSpring: () => 1,
  cancelAnimation: jest.fn(),
  Easing: { bezier: () => (value: number) => value },
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));

it('presents after an initially hidden mount without dismissing an unmounted modal', async () => {
  mockPresent.mockClear();
  mockDismiss.mockClear();
  let tree!: Renderer.ReactTestRenderer;
  const onClose = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePickerSheet
        visible={false}
        description="一个来源"
        onClose={onClose}
      />,
    );
  });
  expect(mockDismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    tree.update(
      <SourcePickerSheet visible description="一个来源" onClose={onClose} />,
    );
  });
  expect(mockPresent).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
  mockPresent.mockClear();
  mockDismiss.mockClear();
});
it('notifies a root route when closing begins, before the native sheet reverse finishes', async () => {
  const onClosing = jest.fn(),
    onClose = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceAdaptiveSheet
        visible
        title="选择弹幕源"
        onClosing={onClosing}
        onClose={onClose}
      />,
    );
  });
  const backdrop = tree.root
    .findByProps({ testID: 'sheet' })
    .props.backdropComponent({});
  try {
    await Renderer.act(async () =>
      tree.root
        .findByProps({ testID: 'sheet' })
        .props.onAnimate(-1, 0, 900, 400),
    );
    expect(
      tree.root.findByProps({ testID: 'sheet' }).props.animationConfigs
        .duration,
    ).toBe(0);
    await Renderer.act(async () => backdrop.props.onPress());
    expect(onClosing).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(mockDismiss.mock.calls.at(-1)?.[0]?.duration).toBe(0);
    expect(onClosing.mock.invocationCallOrder[0]).toBeLessThan(
      mockDismiss.mock.invocationCallOrder.at(-1)!,
    );
  } finally {
    await Renderer.act(async () => tree.unmount());
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});
it('keeps the presented sheet when its owner is covered, while releasing its hardware back handler', async () => {
  const remove = jest.fn(),
    add = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockReturnValue({ remove });
  const onClose = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePickerSheet
        visible
        active
        description="一个来源"
        onClose={onClose}
      />,
    );
  });
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(tree.root.findByProps({ testID: 'sheet' }).props.accessible).toBe(
    false,
  );
  await Renderer.act(async () => {
    tree.update(
      <SourcePickerSheet
        visible
        active={false}
        description="一个来源"
        onClose={onClose}
      />,
    );
  });
  expect(remove).toHaveBeenCalledTimes(1);
  expect(mockDismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    tree.update(
      <SourcePickerSheet
        visible
        active
        description="一个来源"
        onClose={onClose}
      />,
    );
  });
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledTimes(2);
  await Renderer.act(async () => tree.unmount());
  add.mockRestore();
});
it('updates a root closing callback without presenting an already open sheet again', async () => {
  mockPresent.mockClear();
  const first = jest.fn(),
    second = jest.fn(),
    onClose = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceAdaptiveSheet
          visible
          title="弹幕"
          onClosing={first}
          onClose={onClose}
        />,
      );
    });
    await Renderer.act(async () =>
      tree.update(
        <SourceAdaptiveSheet
          visible
          title="弹幕"
          onClosing={second}
          onClose={onClose}
        />,
      ),
    );
    expect(mockPresent).toHaveBeenCalledTimes(1);
    const backdrop = tree.root
      .findByProps({ testID: 'sheet' })
      .props.backdropComponent({});
    await Renderer.act(async () => backdrop.props.onPress());
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});

it('pan-down notifies the root at native reverse start and does not restart an already native-owned dismissal', async () => {
  mockDismiss.mockClear();
  const onClosing = jest.fn(),
    onClose = jest.fn(),
    onDismissed = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  try {
    const view = (visible: boolean) => (
      <SourceAdaptiveSheet
        visible={visible}
        title="弹幕"
        onClosing={onClosing}
        onClose={onClose}
        onDismissed={onDismissed}
      />
    );
    await Renderer.act(async () => {
      tree = Renderer.create(view(true));
    });
    await Renderer.act(async () =>
      tree.root
        .findByProps({ testID: 'sheet' })
        .props.onAnimate?.(0, -1, 100, 900),
    );
    expect(onClosing).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => tree.update(view(false)));
    expect(mockDismiss).not.toHaveBeenCalled();
    expect(onDismissed).not.toHaveBeenCalled();
    await Renderer.act(async () =>
      tree.root.findByProps({ testID: 'sheet' }).props.onDismiss(),
    );
    expect(onDismissed).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});
