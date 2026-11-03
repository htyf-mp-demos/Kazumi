import React from 'react';
import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import {
  SourceVideoPageLayout,
  type SourceVideoPageLayoutHandle,
} from '@/components/SourceVideoPageLayout';
const mockQueue: (() => void)[] = [];
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS:
    (fn: Function) =>
    (...args: unknown[]) =>
      mockQueue.push(() => fn(...args)),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const SafeAreaInsetsContext = React.createContext({
    top: 62,
    bottom: 34,
    left: 59,
    right: 4,
  });
  return {
    SafeAreaInsetsContext,
    useSafeAreaInsets: () => React.useContext(SafeAreaInsetsContext),
  };
});
const ref = React.createRef<SourceVideoPageLayoutHandle>();
let tree: Renderer.ReactTestRenderer;
const opened = jest.fn(),
  closed = jest.fn();
const props = {
  fullscreen: false,
  disableAnimations: false,
  onOpened: opened,
  onClosed: closed,
  renderPlayer: (layout: { fillsWindow: boolean; hasSidePanel: boolean }) => (
    <View testID="layout-player" {...layout} />
  ),
  tabs: <Insets />,
};
function Insets() {
  const safe = require('react-native-safe-area-context').useSafeAreaInsets();
  return <View testID="tab-insets" {...safe} />;
}
async function render(
  p: Partial<React.ComponentProps<typeof SourceVideoPageLayout>> = {},
) {
  await Renderer.act(async () => {
    const node = <SourceVideoPageLayout {...props} {...p} ref={ref} />;
    if (tree) tree.update(node);
    else tree = Renderer.create(node);
  });
}
async function flush() {
  await Renderer.act(async () => {
    while (mockQueue.length) mockQueue.shift()!();
  });
}
const panel = () =>
  tree.root.findAllByProps({ testID: 'source-video-side-panel' });
beforeEach(() => {
  jest.clearAllMocks();
  mockQueue.length = 0;
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined as unknown as Renderer.ReactTestRenderer;
  mockQueue.length = 0;
  jest.restoreAllMocks();
});
test('closed panel unmounts tabs, opens with exact width and consumed child safe insets, and backdrop closes', async () => {
  await render();
  expect(panel()).toHaveLength(0);
  expect(tree.root.findAllByType(Insets)).toHaveLength(0);
  await Renderer.act(async () => ref.current!.toggleSidePanel());
  expect(opened).toHaveBeenCalledTimes(1);
  const body = tree.root.findAllByProps({
    testID: 'source-video-side-content',
  })[0];
  expect(body.props.style[0]).toMatchObject({
    width: 320,
    height: 390,
    paddingRight: 4,
    paddingBottom: 34,
    borderTopLeftRadius: 28,
  });
  expect(
    tree.root.findAllByProps({ testID: 'tab-insets' })[0].props,
  ).toMatchObject({ top: 0, bottom: 0, left: 0, right: 0 });
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '关闭选集面板' })[0]
      .props.onPress(),
  );
  expect(closed).toHaveBeenCalledTimes(1);
  await flush();
  expect(panel()).toHaveLength(0);
});
test('queued close completion cannot remove a reopened panel; fullscreen change resets before painting and never calls onClosed', async () => {
  await render();
  await Renderer.act(async () => ref.current!.toggleSidePanel());
  await Renderer.act(async () => ref.current!.closeSidePanel());
  await Renderer.act(async () => ref.current!.toggleSidePanel());
  await flush();
  expect(panel().length).toBeGreaterThan(0);
  await render({ fullscreen: true });
  expect(panel()).toHaveLength(0);
  expect(closed).toHaveBeenCalledTimes(1);
  await flush();
  expect(panel()).toHaveLength(0);
});
test('PiP removes the side overlay; portrait consumes safe insets exactly once', async () => {
  await render();
  await Renderer.act(async () => ref.current!.toggleSidePanel());
  await render({ isPip: true });
  expect(panel()).toHaveLength(0);
  expect(
    tree.root.findAllByProps({ testID: 'layout-player' })[0].props,
  ).toMatchObject({ fillsWindow: true, hasSidePanel: false });
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  await render();
  expect(
    tree.root.findAllByProps({ testID: 'source-video-page-layout' })[0].props
      .style,
  ).toMatchObject({
    paddingTop: 62,
    paddingBottom: 34,
    paddingLeft: 59,
    paddingRight: 4,
  });
  expect(
    tree.root.findAllByProps({ testID: 'tab-insets' })[0].props,
  ).toMatchObject({ top: 0, bottom: 0, left: 0, right: 0 });
});

test('player keeps the same instance and receives the correct safe insets across fullscreen', async () => {
  const mounts = jest.fn(),
    unmounts = jest.fn();
  function PlayerInsets() {
    const safe = require('react-native-safe-area-context').useSafeAreaInsets();
    React.useEffect(() => {
      mounts();
      return () => unmounts();
    }, []);
    return <View testID="player-insets" {...safe} />;
  }
  jest
    .mocked(require('react-native').useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  const renderPlayer = () => <PlayerInsets />;
  await render({ renderPlayer });
  expect(
    tree.root.findByProps({ testID: 'player-insets' }).props,
  ).toMatchObject({ top: 0, bottom: 0, left: 0, right: 0 });
  await render({ renderPlayer, fullscreen: true });
  expect(
    tree.root.findByProps({ testID: 'player-insets' }).props,
  ).toMatchObject({ top: 62, bottom: 34, left: 59, right: 4 });
  expect(mounts).toHaveBeenCalledTimes(1);
  expect(unmounts).not.toHaveBeenCalled();
  await render({ renderPlayer, fullscreen: false });
  expect(
    tree.root.findByProps({ testID: 'player-insets' }).props,
  ).toMatchObject({ top: 0, bottom: 0, left: 0, right: 0 });
  expect(mounts).toHaveBeenCalledTimes(1);
});
