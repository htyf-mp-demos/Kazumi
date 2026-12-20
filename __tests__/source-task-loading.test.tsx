import React from 'react';
import Renderer from 'react-test-renderer';
import { Dimensions, StyleSheet, View as MockView } from 'react-native';
import { SourcePlaylistLoading } from '@/components/SourcePlaylistLoading';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import {
  useSourceDialogTasks,
  type SourceDialogTaskOwner,
} from '@/hooks/useSourceDialogTasks';
import { useSettingsStore } from '@/stores/settings-store';
import {
  sourceDialogBarrierAlpha,
  sourceDialogContentOpacity,
} from '@/utils/source-dialog-transition';
let mockWidth: number | undefined = 80.4;
const mockSafe = { top: 59, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockSafe,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: () =>
    mockWidth === undefined
      ? undefined
      : { width: mockWidth, height: 16 * 1.43 },
}));
let view: Renderer.ReactTestRenderer | undefined;
const get = (id: string) => view!.root.findAllByProps({ testID: id })[0];
beforeEach(() => {
  mockWidth = 80.4;
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(e.id);
  useSettingsStore.getState().reset();
});
it('uses Source Card margins/padding and fades the complete card independently from the barrier while Back remains available', async () => {
  const handle = new SourceDialogHandle(),
    result = sourceDialogRoutes.show(() => 'owned', handle),
    id = sourceDialogRoutes.current!.id;
  const cancel = jest.fn(() => handle.dismiss()),
    progress = { value: 0.4 };
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceDialogRouteContext.Provider
        value={{
          id,
          progress: progress as any,
          isCurrent: true,
          reversing: false,
        }}
      >
        <SourcePlaylistLoading onCancel={cancel} message="获取中" />
      </SourceDialogRouteContext.Provider>,
    );
  });
  const style = StyleSheet.flatten(get('source-task-loading-card').props.style);
  expect(style).toMatchObject({
    width: 128.4,
    margin: 4,
    padding: 24,
    borderRadius: 12,
  });
  expect(style.sample()).toEqual({ opacity: sourceDialogContentOpacity(0.4) });
  const barrier = get('source-task-loading-barrier');
  expect(barrier.props.accessible).toBe(false);
  expect(barrier.props.onPress).toBeUndefined();
  expect(
    StyleSheet.flatten(
      get('source-task-loading-barrier-paint').props.style,
    ).sample(),
  ).toEqual({
    backgroundColor: `#000000${sourceDialogBarrierAlpha(0.4).toString(16).padStart(2, '0')}`,
  });
  await Renderer.act(async () => {
    expect(sourceDialogRoutes.back()).toBe(true);
  });
  await result;
  expect(cancel).toHaveBeenCalledTimes(1);
});
it('keeps genuinely constrained large text inside the safe width while an enabled barrier invokes cancellation', async () => {
  mockWidth = 1000;
  const cancel = jest.fn();
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourcePlaylistLoading
        onCancel={cancel}
        maskDismiss
        message="较长的加载文字"
      />,
    );
  });
  expect(
    StyleSheet.flatten(get('source-task-loading-card').props.style).width,
  ).toBe(394);
  const text = view!.root
    .findAllByProps({ children: '较长的加载文字' })
    .find(n => StyleSheet.flatten(n.props.style)?.fontSize === 16)!;
  expect(text.props.intrinsic).toBe(false);
  expect(StyleSheet.flatten(text.props.style).width).toBe(346);
  await Renderer.act(async () =>
    get('source-task-loading-barrier').props.onPress(),
  );
  expect(cancel).toHaveBeenCalledTimes(1);
});
it('uses native intrinsic measurement for system fonts without painting a wrongly wrapped first layout', async () => {
  useSettingsStore.getState().set('useSystemFont', true);
  mockWidth = undefined;
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourcePlaylistLoading onCancel={jest.fn()} message="Loading..." />,
    );
  });
  expect(
    StyleSheet.flatten(get('source-task-loading-card').props.style).opacity,
  ).toBe(0);
  await Renderer.act(async () =>
    get('source-task-loading-measure').props.onTextLayout({
      nativeEvent: { lines: [{ width: 73.3 }] },
    }),
  );
  expect(
    StyleSheet.flatten(get('source-task-loading-card').props.style).width,
  ).toBeCloseTo(121.3);
  expect(
    StyleSheet.flatten(get('source-task-loading-card').props.style).opacity,
  ).toBeUndefined();
});
it('owns live tasks after development effect replay and permanently rejects a stale facade after owner unmount', async () => {
  let owner!: SourceDialogTaskOwner<{ navigate: () => void }>;
  function Owner() {
    owner = useSourceDialogTasks({ navigate: jest.fn() });
    return (
      <MockView testID="owner" accessibilityState={{ busy: owner.isRunning }} />
    );
  }
  await Renderer.act(async () => {
    view = Renderer.create(
      <React.StrictMode>
        <Owner />
        <SourceDialogRouteHost />
      </React.StrictMode>,
    );
  });
  let release!: (value: number) => void;
  const operation = new Promise<number>(resolve => {
      release = resolve;
    }),
    cancel = jest.fn();
  let running!: Promise<void>;
  await Renderer.act(async () => {
    running = owner.run(async task => {
      await task.loading({ action: () => operation, onCancel: cancel });
    });
  });
  expect(owner.isRunning).toBe(true);
  expect(get('owner').props.accessibilityState.busy).toBe(true);
  const stale = owner;
  await Renderer.act(async () => view!.unmount());
  view = undefined;
  await running;
  expect(cancel).toHaveBeenCalledTimes(1);
  release(1);
  await Promise.resolve();
  const action = jest.fn();
  await stale.run(action);
  expect(action).not.toHaveBeenCalled();
  expect(stale.isRunning).toBe(false);
});

it('keeps a covered task running and restores cancellation when it is current again', async () => {
  const handle = new SourceDialogHandle();
  const cancel = jest.fn(() => handle.dismiss());
  await Renderer.act(async () => {
    sourceDialogRoutes.show(
      () => <SourcePlaylistLoading onCancel={cancel} maskDismiss />,
      handle,
    );
    view = Renderer.create(<SourceDialogRouteHost />);
  });
  const barrier = get('source-task-loading-barrier');
  const press = barrier.props.onPress;
  const escape = view!.root.findAllByProps({ accessibilityViewIsModal: true })
    .find(node => typeof node.props.onAccessibilityEscape === 'function')
    ?.props.onAccessibilityEscape;
  await Renderer.act(async () => {
    sourceDialogRoutes.show(() => <MockView />);
    press();
  });
  expect(cancel).not.toHaveBeenCalled();
  expect(barrier.props.accessible).toBe(false);
  await Renderer.act(async () => { escape(); });
  expect(cancel).not.toHaveBeenCalled();
  await Renderer.act(async () => { sourceDialogRoutes.back(); });
  await Renderer.act(async () => { escape(); press(); });
  expect(cancel).not.toHaveBeenCalled();
  await Renderer.act(async () => { get('source-task-loading-barrier').props.onPress(); });
  expect(cancel).toHaveBeenCalledTimes(1);
});
