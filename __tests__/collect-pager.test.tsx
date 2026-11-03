import React from 'react';
import Renderer from 'react-test-renderer';
import { Animated, View } from 'react-native';
import { useCollectTabs } from '@/hooks/useCollectTabs';
let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
let tree: Renderer.ReactTestRenderer, latest: ReturnType<typeof useCollectTabs>;
const changed = jest.fn(),
  frames: {
    value: Animated.Value;
    to: number;
    duration?: number;
    stop: jest.Mock;
    finish?: ((r: { finished: boolean }) => void) | null;
  }[] = [];
function sample(value: Animated.Value) {
  let result = 0;
  value.stopAnimation(x => {
    result = x;
  });
  return result;
}
function Harness({
  paged = true,
  width = 402,
}: {
  paged?: boolean;
  width?: number;
}) {
  latest = useCollectTabs(width, paged, changed);
  return <View />;
}
beforeEach(() => {
  mockReduced = false;
  frames.length = 0;
  changed.mockClear();
  jest.spyOn(Animated, 'timing').mockImplementation((value, c) => {
    const f: (typeof frames)[number] = {
      value: value as Animated.Value,
      to: c.toValue as number,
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
test('six-tab controller starts watching and nonadjacent warps retain keyed order until the page clock finishes', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Harness />);
  });
  expect(latest.selected).toBe(1);
  await Renderer.act(async () => latest.select(5));
  expect(latest.order).toEqual([0, 4, 2, 3, 1, 5]);
  expect(changed).toHaveBeenLastCalledWith(5);
  expect(frames.map(x => [x.to, x.duration])).toEqual([
    [5, 300],
    [5, 300],
  ]);
  await Renderer.act(async () => {
    frames[0].value.setValue(5);
    frames[0].finish?.({ finished: true });
  });
  expect(latest.controller.current.indexIsChanging).toBe(false);
  expect(latest.order).not.toEqual([0, 1, 2, 3, 4, 5]);
  await Renderer.act(async () => frames[1].finish?.({ finished: true }));
  expect(latest.order).toEqual([0, 1, 2, 3, 4, 5]);
});
test('reduced-motion changes recreate the controller at selected category; stopped completion cannot revive a stale transition', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Harness />);
  });
  await Renderer.act(async () => latest.select(4));
  const old = [...frames];
  mockReduced = true;
  await Renderer.act(async () => tree.update(<Harness />));
  expect(latest.selected).toBe(4);
  expect(sample(latest.position)).toBe(4);
  expect(latest.controller.current).toMatchObject({
    index: 4,
    previousIndex: 4,
    indexIsChanging: false,
    completed: true,
  });
  await Renderer.act(async () =>
    old.forEach(x => x.finish?.({ finished: true })),
  );
  expect(latest.order).toEqual([0, 1, 2, 3, 4, 5]);
  await Renderer.act(async () => latest.select(2));
  expect(frames.slice(-2).every(x => x.duration === 0)).toBe(true);
});
test('native drag interrupts programmatic motion and final fractional updates select Source rounded index', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Harness />);
  });
  await Renderer.act(async () => latest.select(5));
  await Renderer.act(async () => latest.pagerProps.onScrollBeginDrag());
  expect(frames.every(x => x.stop.mock.calls.length > 0)).toBe(true);
  await Renderer.act(async () =>
    latest.pagerProps.onScroll({
      nativeEvent: { contentOffset: { x: 2.2 * 402, y: 0 } },
    } as any),
  );
  expect(latest.selected).toBe(2);
  expect(sample(latest.position)).toBeCloseTo(2.2);
  await Renderer.act(async () =>
    latest.pagerProps.onMomentumScrollEnd({
      nativeEvent: { contentOffset: { x: 3 * 402, y: 0 } },
    } as any),
  );
  expect(latest.selected).toBe(3);
  expect(latest.controller.current.completed).toBe(true);
});
