import React from 'react';
import Renderer from 'react-test-renderer';
import { Dimensions, StyleSheet, View, Text as MockText } from 'react-native';
import {
  MaterialSnackBar,
  SourceSnackBarSurface,
} from '@/components/MaterialUi';
import { SourceToastHost } from '@/components/SourceToastHost';
import {
  activateSourceToast,
  observeSourceToastPages,
  removeSourceToast,
  scheduleSourceToastPageClear,
  setSourceToastPage,
  showSourceToast,
  useSourceToast,
  sourceToastPageKeys,
  sourceToastActivePage,
} from '@/services/source-toast';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 60, left: 2, right: 3, bottom: 34 }),
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/hooks/useAccessibleNavigation', () => ({
  useAccessibleNavigation: () => false,
}));
jest.mock('@/services/flutter-font', () => ({
  measureFlutterTextWidth: () => 42,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: React.PropsWithChildren) => children,
  usePanGesture: (options: unknown) => options,
}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (callback: (...args: unknown[]) => unknown) => callback,
}));
let tree: Renderer.ReactTestRenderer | undefined;
let frames: (() => void)[];
beforeEach(() => {
  jest.useFakeTimers();
  removeSourceToast();
  setSourceToastPage('page-a');
  frames = [];
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(callback => {
      frames.push(() => callback(0));
      return frames.length;
    });
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => {
    tree?.unmount();
    removeSourceToast();
  });
  tree = undefined;
  for (const frame of frames) frame();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('same text is a fresh global request, stale dismissal cannot close it, and replacement retires the previous owner once', () => {
  const old = jest.fn(),
    next = jest.fn();
  const first = showSourceToast({ message: '相同', onDismiss: old });
  const second = showSourceToast({ message: '相同', onDismiss: next });
  expect(second).toBeGreaterThan(first);
  expect(old).toHaveBeenCalledTimes(1);
  removeSourceToast(first);
  expect(useSourceToast.getState().current?.revision).toBe(second);
  removeSourceToast(second);
  removeSourceToast(second);
  expect(next).toHaveBeenCalledTimes(1);
});
test('push retains the toast; pop/replace/remove coalesce after-frame clearing and preserve a new post-navigation toast', () => {
  showSourceToast({ message: '旧页面' });
  observeSourceToastPages(['a'], ['a', 'b']);
  expect(frames).toHaveLength(0);
  observeSourceToastPages(['a', 'b'], ['a']);
  scheduleSourceToastPageClear();
  expect(frames).toHaveLength(1);
  showSourceToast({ message: '导航之后的新提示' });
  frames.shift()!();
  expect(useSourceToast.getState().current?.message).toBe('导航之后的新提示');
  observeSourceToastPages(['a'], ['replacement']);
  frames.shift()!();
  expect(useSourceToast.getState().current).toBeNull();
});
test('nested settings removal is observed even when the root key stays, while tab selection keeps stack identities', () => {
  const initial = {
    type: 'stack',
    index: 1,
    routes: [
      {
        key: 'main',
        state: {
          type: 'tab',
          index: 0,
          routes: [{ key: 'popular' }, { key: 'my' }],
        },
      },
      {
        key: 'settings',
        state: {
          type: 'stack',
          index: 1,
          routes: [{ key: 'sync' }, { key: 'logs' }],
        },
      },
    ],
  };
  const popped = {
    ...initial,
    routes: [
      initial.routes[0],
      {
        key: 'settings',
        state: { type: 'stack', index: 0, routes: [{ key: 'sync' }] },
      },
    ],
  };
  expect(sourceToastPageKeys(initial)).toEqual([
    'main',
    'settings',
    'sync',
    'logs',
  ]);
  expect(sourceToastActivePage(initial)).toBe('logs');
  expect(sourceToastActivePage(popped)).toBe('sync');
  showSourceToast({ message: '日志旧提示' });
  observeSourceToastPages(
    sourceToastPageKeys(initial),
    sourceToastPageKeys(popped),
  );
  frames.shift()!();
  expect(useSourceToast.getState().current).toBeNull();
});
test('action starts Source reverse exit and invokes business action once in a microtask without deleting a replacement', async () => {
  const seen: unknown[] = [];
  const id = showSourceToast({
    message: '旧',
    onAction: () => {
      seen.push(useSourceToast.getState().current?.hiding);
      showSourceToast({ message: '动作之后' });
    },
  });
  activateSourceToast(id);
  expect(seen).toEqual([]);
  expect(useSourceToast.getState().current?.hiding).toBe(true);
  await Promise.resolve();
  expect(seen).toEqual([true]);
  expect(useSourceToast.getState().current?.message).toBe('动作之后');
  activateSourceToast(id);
  await Promise.resolve();
  expect(seen).toHaveLength(1);
});
test('legacy page emitter unmount does not remove the root toast; host lifetime ends it after the requested duration', async () => {
  const dismissed = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <MaterialSnackBar message="跨页面" onDismiss={dismissed} />
        <SourceToastHost mainShell={false} />
      </>,
    );
  });
  expect(tree!.root.findByType(SourceSnackBarSurface).props.message).toBe(
    '跨页面',
  );
  await Renderer.act(async () => {
    tree!.update(<SourceToastHost mainShell={false} />);
  });
  expect(useSourceToast.getState().current?.message).toBe('跨页面');
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1999);
  });
  expect(useSourceToast.getState().current).not.toBeNull();
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  expect(useSourceToast.getState().current).toBeNull();
  expect(dismissed).not.toHaveBeenCalled();
});
test('replacing one page notice does not let its old owner callback clear the newer state; old timers cannot dismiss the replacement', async () => {
  const dismiss = jest.fn();
  const view = (message: string) => (
    <>
      <MaterialSnackBar message={message} onDismiss={dismiss} />
      <SourceToastHost mainShell={false} />
    </>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(view('first'));
  });
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
    tree!.update(view('second'));
  });
  expect(dismiss).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1001);
  });
  expect(useSourceToast.getState().current?.message).toBe('second');
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(999);
  });
  expect(useSourceToast.getState().current).toBeNull();
  expect(dismiss).toHaveBeenCalledTimes(1);
});
test('root action survives initiating page disposal and a callback-created toast survives the surface close', async () => {
  const action = jest.fn(() => showSourceToast({ message: '完成' }));
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <MaterialSnackBar
          message="添加规则"
          actionLabel="打开"
          onAction={action}
          onDismiss={() => {}}
        />
        <SourceToastHost mainShell={false} />
      </>,
    );
  });
  await Renderer.act(async () => {
    tree!.update(<SourceToastHost mainShell={false} />);
  });
  expect(useSourceToast.getState().current?.actionLabel).toBe('打开');
  const button = tree!.root
    .findAllByProps({ accessibilityLabel: '打开' })
    .find(n => typeof n.props.onPress === 'function')!;
  await Renderer.act(async () => {
    button.props.onPress();
    await Promise.resolve();
  });
  expect(action).toHaveBeenCalledTimes(1);
  expect(useSourceToast.getState().current?.message).toBe('完成');
});
test('toast follows current scaffold, avoids the portrait navigation bar, and drops the old page footer offset after a push', async () => {
  showSourceToast({ message: '布局', bottomOffset: 64 });
  await Renderer.act(async () => {
    tree = Renderer.create(<SourceToastHost mainShell={false} />);
  });
  expect(tree!.root.findByType(SourceSnackBarSurface).props.bottomOffset).toBe(
    64,
  );
  await Renderer.act(async () => {
    setSourceToastPage('page-b');
    tree!.update(<SourceToastHost mainShell />);
  });
  expect(tree!.root.findByType(SourceSnackBarSurface).props.bottomOffset).toBe(
    80,
  );
  const outer = tree!.root
    .findAllByType(View)
    .find(n => n.props.accessibilityLiveRegion === 'polite')!;
  expect(StyleSheet.flatten(outer.props.style)).toMatchObject({
    bottom: 114,
    left: 17,
    right: 18,
  });
  await Renderer.act(async () => {
    Dimensions.set({
      window: { width: 900, height: 600, scale: 3, fontScale: 1 },
      screen: { width: 900, height: 600, scale: 3, fontScale: 1 },
    });
  });
  expect(tree!.root.findByType(SourceSnackBarSurface).props.bottomOffset).toBe(
    0,
  );
  expect(
    tree!.root
      .findAllByType(View)
      .some(n => StyleSheet.flatten(n.props.style)?.maxWidth === 600),
  ).toBe(true);
});
