import React from 'react';
import Renderer from 'react-test-renderer';
import { Animated, View, Text as MockText } from 'react-native';
import { SyncExpansion } from '@/components/SourceSyncWidgets';
jest.mock('@/components/FlutterLinearProgress', () => ({
  FlutterLinearProgress: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
let tree: Renderer.ReactTestRenderer,
  mounts = 0;
const frames: {
  value: Animated.Value;
  duration?: number;
  finish?: ((r: { finished: boolean }) => void) | null;
  stop: jest.Mock;
}[] = [];
function Child() {
  const [id] = React.useState(() => ++mounts);
  return <View testID="child" accessibilityLabel={String(id)} />;
}
function children() {
  return tree.root.findAllByType(View).filter(n => n.props.testID === 'child');
}
function press() {
  tree.root
    .findAllByProps({ accessibilityLabel: '账号，授权' })
    .find(n => typeof n.props.onPress === 'function')!
    .props.onPress();
}
beforeEach(() => {
  mockReduced = false;
  frames.length = 0;
  mounts = 0;
  jest.spyOn(Animated, 'timing').mockImplementation((value, c) => {
    const f: (typeof frames)[number] = {
      value: value as Animated.Value,
      duration: c.duration,
      stop: jest.fn(),
    };
    frames.push(f);
    f.stop.mockImplementation(() => f.finish?.({ finished: false }));
    return {
      start: cb => {
        f.finish = cb;
      },
      stop: f.stop,
      reset: jest.fn(),
    };
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.restoreAllMocks();
});
test('Source account maintainState retains a hidden body; preference bodies are removed only at the dismissed endpoint', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SyncExpansion title="账号" subtitle="授权" icon="sync" maintainState>
        <Child />
      </SyncExpansion>,
    );
  });
  const original = tree.root.findByProps({ testID: 'child' }).props
    .accessibilityLabel;
  await Renderer.act(async () => press());
  await Renderer.act(async () => {
    frames[0].value.setValue(1);
    frames[0].finish?.({ finished: true });
  });
  await Renderer.act(async () => press());
  await Renderer.act(async () => {
    frames[1].value.setValue(0);
    frames[1].finish?.({ finished: true });
  });
  expect(children()[0].props.accessibilityLabel).toBe(original);
  await Renderer.act(async () => tree.unmount());
  frames.length = 0;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SyncExpansion title="账号" subtitle="授权" icon="sync">
        <Child />
      </SyncExpansion>,
    );
  });
  expect(children()).toHaveLength(0);
  await Renderer.act(async () => press());
  await Renderer.act(async () => {
    frames[0].value.setValue(1);
    frames[0].finish?.({ finished: true });
  });
  await Renderer.act(async () => press());
  expect(children()).toHaveLength(1);
  await Renderer.act(async () => {
    frames[1].value.setValue(0);
    frames[1].finish?.({ finished: true });
  });
  expect(children()).toHaveLength(0);
});
test('Source remaining-distance timing, stale close completion and reduced-motion factor preserve the latest expansion', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SyncExpansion title="账号" subtitle="授权" icon="sync" initiallyExpanded>
        <Child />
      </SyncExpansion>,
    );
  });
  await Renderer.act(async () => press());
  expect(frames[0].duration).toBe(200);
  await Renderer.act(async () => frames[0].value.setValue(0.6));
  await Renderer.act(async () => press());
  expect(frames[1].duration).toBe(80);
  await Renderer.act(async () => frames[0].finish?.({ finished: true }));
  expect(children()).toHaveLength(1);
  await Renderer.act(async () => {
    frames[1].value.setValue(1);
    frames[1].finish?.({ finished: true });
  });
  mockReduced = true;
  await Renderer.act(async () =>
    tree.update(
      <SyncExpansion title="账号" subtitle="授权" icon="sync" initiallyExpanded>
        <Child />
      </SyncExpansion>,
    ),
  );
  await Renderer.act(async () => press());
  expect(frames[2].duration).toBe(10);
});
