import Renderer from 'react-test-renderer';
import { BackHandler } from 'react-native';
import * as Native from 'react-native';
import {
  SourceAdaptiveSheet,
  SourcePickerSheet,
} from '@/components/SourcePickerSheet';
const mockPresent = jest.fn(),
  mockDismiss = jest.fn(),
  mockSpring = jest.fn(() => 1);
let mockReduced = true;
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
          {props.handleComponent?.({})}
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
  withSpring: () => mockSpring(),
  ReduceMotion: { Never: 'never' },
  cancelAnimation: jest.fn(),
  Easing: { bezier: () => (value: number) => value },
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));
const mockSafe = { top: 62, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockSafe,
}));

it.each([true, false])('does not replay an open sheet entrance after reduced motion changes (initially %s)', async initiallyReduced => {
  jest.useFakeTimers();
  mockReduced = initiallyReduced;
  mockSpring.mockClear();
  const onClose = jest.fn();
  const render = () => (
    <SourcePickerSheet visible description="一个来源" onClose={onClose} />
  );
  let tree: Renderer.ReactTestRenderer | undefined;
  try {
    await Renderer.act(async () => { tree = Renderer.create(render()); });
    await Renderer.act(async () => jest.runOnlyPendingTimers());
    const expectedEntrances = initiallyReduced ? 0 : 1;
    expect(mockSpring).toHaveBeenCalledTimes(expectedEntrances);
    mockReduced = true;
    await Renderer.act(async () => tree!.update(render()));
    mockReduced = false;
    await Renderer.act(async () => tree!.update(render()));
    await Renderer.act(async () => jest.runOnlyPendingTimers());
    expect(mockSpring).toHaveBeenCalledTimes(expectedEntrances);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockReduced = true;
    mockPresent.mockClear();
    mockDismiss.mockClear();
    jest.useRealTimers();
  }
});

it('centers the playback source panel inside landscape insets without narrowing the backdrop', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 840, height: 400, scale: 3, fontScale: 1,
  });
  const safe = { ...mockSafe };
  Object.assign(mockSafe, { top: 52, bottom: 21, left: 59, right: 0 });
  let tree: Renderer.ReactTestRenderer | undefined;
  try {
    const renderSheet = (active: boolean) => (
      <SourcePickerSheet visible active={active} description="一个来源" onClose={jest.fn()} />
    );
    await Renderer.act(async () => {
      tree = Renderer.create(renderSheet(true));
    });
    const modal = tree!.root.findByProps({ testID: 'sheet' }).props;
    expect(modal.containerStyle.marginLeft).toBeCloseTo(147.1);
    expect(modal.containerStyle.marginRight).toBeCloseTo(88.1);
    expect(modal.snapPoints).toEqual([348]);
    const backdropStyle = Native.StyleSheet.absoluteFill;
    expect(modal.backdropComponent({ style: backdropStyle }).props.style).toBe(backdropStyle);
    expect(tree!.root.findAll(node =>
      typeof node.type === 'string' && node.props.style?.paddingBottom === mockSafe.bottom,
    )).toHaveLength(1);
    await Renderer.act(async () => tree!.update(renderSheet(false)));
    const covered = tree!.root.findByProps({ testID: 'sheet' }).props
      .backdropComponent({ style: backdropStyle });
    expect(covered.props).toMatchObject({ style: backdropStyle, pointerEvents: 'none' });
    expect(covered.props.children.props.style).toBe(backdropStyle);
    dimensions.mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
    Object.assign(mockSafe, { top: 62, bottom: 34, left: 0, right: 0 });
    await Renderer.act(async () => tree!.update(renderSheet(true)));
    const portrait = tree!.root.findByProps({ testID: 'sheet' }).props;
    expect(portrait.containerStyle).toEqual({ marginLeft: 0, marginRight: 0 });
    expect(portrait.backdropComponent({ style: backdropStyle }).props.style).toBe(backdropStyle);
    expect(mockPresent).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    Object.assign(mockSafe, safe);
    dimensions.mockRestore();
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});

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
  expect(tree.root.findByProps({ testID: 'sheet' }).props).toMatchObject({
    activeOffsetY: [-18, 18],
    failOffsetX: [-18, 18],
  });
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
    await Renderer.act(async () => backdrop.props.children.props.onPress());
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
  const modal = () => tree.root.findByProps({ testID: 'sheet' }).props;
  const dragHandle = () => tree.root.findAllByProps({
    accessibilityLabel: '关闭',
  }).find(node => typeof node.props.onAccessibilityAction === 'function')!.props;
  const dismiss = { nativeEvent: { actionName: 'dismiss' } };
  expect(dragHandle().accessibilityActions).toEqual([{ name: 'dismiss', label: '关闭' }]);
  expect(modal().backdropComponent({}).props.pressBehavior).toBe('none');
  const earlierBackdropPress = modal().backdropComponent({}).props.children.props.onPress;
  const contentEscape = () => tree.root.findAll(
    node => typeof node.type === 'string' &&
      node.props.pointerEvents === 'auto' &&
      typeof node.props.onAccessibilityEscape === 'function',
  )[0]!.props.onAccessibilityEscape;
  const earlierEscape = contentEscape();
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
  const closeButton = () =>
    tree.root.findByProps({
      accessibilityLabel: '关闭',
      accessibilityRole: 'button',
    }).props;
  expect(closeButton().disabled).toBe(true);
  expect(dragHandle()).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
    accessibilityActions: [],
  });
  expect(remove).toHaveBeenCalledTimes(1);
  expect(modal()).toMatchObject({
    enablePanDownToClose: false,
    enableContentPanningGesture: false,
    enableHandlePanningGesture: false,
  });
  const coveredBackdrop = modal().backdropComponent({});
  expect(coveredBackdrop.props).toMatchObject({
    pointerEvents: 'none',
    accessibilityElementsHidden: true,
  });
  expect(coveredBackdrop.props.children.props).toMatchObject({
    accessible: false,
    pressBehavior: 'none',
  });
  expect(
    tree.root.findAllByProps({ accessibilityElementsHidden: true })
      .some(node => node.props.pointerEvents === 'none'),
  ).toBe(true);
  await Renderer.act(async () => {
    modal().onChange(0);
    earlierBackdropPress();
    earlierEscape();
    dragHandle().onAccessibilityAction(dismiss);
    closeButton().onPress();
  });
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
  expect(modal().enablePanDownToClose).toBe(true);
  expect(closeButton().disabled).toBe(false);
  await Renderer.act(async () => { contentEscape()(); });
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
  mockDismiss.mockClear();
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
    await Renderer.act(async () => backdrop.props.children.props.onPress());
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

it('delivers an early close exactly once across native opening and dismiss callbacks', async () => {
  mockDismiss.mockClear();
  const onClose = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceAdaptiveSheet visible title="播放来源" onClose={onClose} />,
      );
    });
    const sheet = () => tree.root.findByProps({ testID: 'sheet' }).props;
    await Renderer.act(async () => sheet().backdropComponent({}).props.children.props.onPress());
    expect(mockDismiss).not.toHaveBeenCalled();
    await Renderer.act(async () => {
      sheet().onAnimate(-1, 0);
      sheet().onChange(0);
      sheet().onAnimate(0, -1);
    });
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    await Renderer.act(async () => {
      sheet().onDismiss();
      sheet().onDismiss();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});

it('ignores native and backdrop callbacks delivered after the sheet unmounts', async () => {
  mockDismiss.mockClear();
  const onClose = jest.fn(), onClosing = jest.fn(), onDismissed = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceAdaptiveSheet visible title="播放来源" onClose={onClose}
        onClosing={onClosing} onDismissed={onDismissed} />,
    );
  });
  const callbacks = tree.root.findByProps({ testID: 'sheet' }).props;
  const press = callbacks.backdropComponent({}).props.children.props.onPress;
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    press();
    callbacks.onAnimate(0, -1);
    callbacks.onDismiss();
  });
  expect(onClosing).not.toHaveBeenCalled();
  expect(onDismissed).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(mockDismiss).not.toHaveBeenCalled();
  mockPresent.mockClear();
});

it('notifies closing once when an early backdrop close overlaps a native pan-down', async () => {
  const onClosing = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceAdaptiveSheet
          visible
          title="播放来源"
          onClose={jest.fn()}
          onClosing={onClosing}
        />,
      );
    });
    const callbacks = tree.root.findByProps({ testID: 'sheet' }).props;
    await Renderer.act(async () => {
      callbacks.backdropComponent({}).props.children.props.onPress();
      callbacks.onAnimate(0, -1);
    });
    expect(onClosing).toHaveBeenCalledTimes(1);
    expect(mockDismiss).not.toHaveBeenCalled();
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockPresent.mockClear();
    mockDismiss.mockClear();
  }
});
