import React from 'react';
import Renderer from 'react-test-renderer';
import { BackHandler, View as MockView } from 'react-native';
import { SourceDialogScreen } from '@/navigation/SourceDialogScreen';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
let mockFocused = true;
const mockProgress = {};
const mockDisposed = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('@react-navigation/stack', () => ({
  useCardAnimation: () => ({ current: { progress: mockProgress } }),
}));
jest.mock('@/navigation/source-stack-adapter', () => ({
  registerSourceDialogProgress: () => () => {},
}));
jest.mock('@/components/SourceDialogRouteHost', () => ({
  SourceDialogRouteSurface: ({ entry, isCurrent }: any) => {
    const React = require('react');
    const [count, setCount] = React.useState(0);
    React.useEffect(() => () => mockDisposed(), []);
    return (
      <MockView
        testID="navigation-surface"
        nativeID={String(entry.id)}
        accessibilityState={{ selected: isCurrent }}
        accessibilityValue={{ now: count }}
        onTouchEnd={() => setCount((n: number) => n + 1)}
      />
    );
  },
}));
let view: Renderer.ReactTestRenderer | undefined;
let current: number | undefined;
let detach: (() => void) | undefined;
let back: (() => boolean | null | undefined) | undefined;
const get = () =>
  view!.root.findAllByProps({ testID: 'navigation-surface' })[0];
const props = (id: number): any => ({
  route: {
    name: 'KazumiDialog',
    key: 'native-modal',
    params: { dialogId: id },
  },
  navigation: {},
});
beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  current = undefined;
  back = undefined;
  detach = sourceDialogRoutes.attachNavigator({
    currentDialog: () => (mockFocused ? current : undefined),
    push: id => {
      current = id;
    },
    remove: () => {
      current = undefined;
    },
  });
  const subscribe = BackHandler.addEventListener.bind(BackHandler);
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((event, listener) => {
      const captured = () =>
        listener({ type: 'hardwareBackPress', timeStamp: 0 });
      back = captured;
      const sub = subscribe(event, listener),
        remove = sub.remove.bind(sub);
      sub.remove = () => {
        if (back === captured) back = undefined;
        remove();
      };
      return sub;
    });
});
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(entry.id);
  detach?.();
  jest.restoreAllMocks();
});
it('drops focus ownership for a retired route while retaining the same mounted subtree until native disposal', async () => {
  const handle = new SourceDialogHandle();
  const result = sourceDialogRoutes.show(() => 'root node', handle);
  const id = current!;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogScreen {...props(id)} />);
  });
  await Renderer.act(async () => get().props.onTouchEnd());
  await Renderer.act(async () =>
    sourceDialogRoutes.navigationRetired(id, 'replacement'),
  );
  await result;
  expect(get().props.accessibilityState.selected).toBe(false);
  expect(get().props.accessibilityValue.now).toBe(1);
  expect(mockDisposed).not.toHaveBeenCalled();
  expect(back?.()).toBe(false);
  await Renderer.act(async () => view!.unmount());
  view = undefined;
  expect(mockDisposed).toHaveBeenCalledTimes(1);
  expect(sourceDialogRoutes.getSnapshot()).toEqual([]);
});
it('keeps mounted state beneath a covering page, restores focused Back ownership, and disposes at Source exit', async () => {
  const handle = new SourceDialogHandle();
  const result = sourceDialogRoutes.show(() => 'root node', handle);
  const id = current!;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogScreen {...props(id)} />);
  });
  expect(sourceDialogRoutes.hasNavigationScreen(id)).toBe(true);
  await Renderer.act(async () => get().props.onTouchEnd());
  let saving = true;
  sourceDialogRoutes.setClose(id, () => {
    if (!saving) handle.dismiss();
  });
  await Renderer.act(async () => {
    expect(back?.()).toBe(true);
  });
  expect(handle.isActive).toBe(true);
  mockFocused = false;
  await Renderer.act(async () =>
    view!.update(<SourceDialogScreen {...props(id)} />),
  );
  expect(back).toBeUndefined();
  expect(get().props.accessibilityState.selected).toBe(false);
  expect(get().props.accessibilityValue.now).toBe(1);
  expect(mockDisposed).not.toHaveBeenCalled();
  mockFocused = true;
  await Renderer.act(async () =>
    view!.update(<SourceDialogScreen {...props(id)} />),
  );
  saving = false;
  await Renderer.act(async () => {
    expect(back?.()).toBe(true);
  });
  await result;
  expect(get().props.accessibilityState.selected).toBe(false);
  expect(get().props.accessibilityValue.now).toBe(1);
  const entry = sourceDialogRoutes.getSnapshot()[0];
  await Renderer.act(async () =>
    sourceDialogRoutes.complete(id, entry.revision),
  );
  expect(
    view!.root.findAllByProps({ testID: 'navigation-surface' }),
  ).toHaveLength(0);
  expect(mockDisposed).toHaveBeenCalledTimes(1);
});
it('keys a different dialog identity separately and disposes the old owner instead of reusing its local input state', async () => {
  const first = new SourceDialogHandle(),
    second = new SourceDialogHandle();
  const firstResult = sourceDialogRoutes.show(() => 'first', first);
  const firstId = current!;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogScreen {...props(firstId)} />);
  });
  await Renderer.act(async () => get().props.onTouchEnd());
  await Renderer.act(async () => {
    void sourceDialogRoutes.show(() => 'second', second);
  });
  const secondId = current!;
  await Renderer.act(async () =>
    view!.update(<SourceDialogScreen {...props(secondId)} />),
  );
  await firstResult;
  expect(first.isActive).toBe(false);
  expect(second.isActive).toBe(true);
  expect(get().props.accessibilityValue.now).toBe(0);
  expect(get().props.nativeID).toBe(String(secondId));
  expect(mockDisposed).toHaveBeenCalledTimes(1);
});
