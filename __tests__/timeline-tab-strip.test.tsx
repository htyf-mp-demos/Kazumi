import React from 'react';
import Renderer from 'react-test-renderer';
import { Animated, ScrollView, Text as MockText, View } from 'react-native';
import { TimelineWeekPager } from '@/components/TimelineWeekPager';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sourceTabEase } from '@/utils/source-tab-motion';

jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: jest.fn(() => false),
}));
let tree: Renderer.ReactTestRenderer | undefined;
const frames: {
  value: Animated.Value;
  config: Animated.TimingAnimationConfig;
  stop: jest.Mock;
  end?: Animated.EndCallback;
}[] = [];
let timing: jest.SpyInstance;
beforeEach(() => {
  jest.mocked(useReducedMotion).mockReturnValue(false);
  timing = jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => {
      const frame = {
        value: value as Animated.Value,
        config,
        stop: jest.fn(),
        end: undefined as Animated.EndCallback | undefined,
      };
      frames.push(frame);
      frame.stop.mockImplementation(() => frame.end?.({ finished: false }));
      return {
        start: callback => {
          frame.end = callback;
        },
        stop: frame.stop,
        reset: jest.fn(),
      };
    });
});
afterEach(async () => {
  await Renderer.act(async () => {
    tree?.unmount();
  });
  tree = undefined;
  timing.mockRestore();
  frames.length = 0;
});
function render(fontScale = 2, width = 320, loading = false) {
  return (
    <TimelineWeekPager
      width={width}
      height={748}
      fontScale={fontScale}
      initialDay={2}
      today={2}
      counts={[1, 2, 3, 4, 5, 6, 7]}
      loading={loading}
    >
      {day => <View accessibilityLabel={`day-${day}`} />}
    </TimelineWeekPager>
  );
}
async function mount() {
  await Renderer.act(async () => {
    tree = Renderer.create(render());
  });
  return tree!;
}
function strip() {
  return tree!.root
    .findAllByType(ScrollView)
    .find(n => !n.props.pagingEnabled)!;
}
function pager() {
  return tree!.root.findAll(
    n =>
      typeof n.props.onMomentumScrollEnd === 'function' &&
      typeof n.props.onScrollBeginDrag === 'function',
  )[0];
}
function commands() {
  const node = strip().instance,
    fn = jest.mocked(node.scrollTo);
  return fn.mock.calls.filter(
    (_: unknown, i: number) => fn.mock.contexts[i] === node,
  );
}
const event = (x: number) => ({ nativeEvent: { contentOffset: { x } } });
async function tap(label: string) {
  await Renderer.act(async () => {
    tree!.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'tab' &&
          n.props.accessibilityLabel.startsWith(label) &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress();
  });
}

test('first layout jumps to the selected center; a far tap uses clamped300msSource easing', async () => {
  await mount();
  expect(commands().at(-1)).toEqual([{ x: 60, animated: false }]);
  expect(frames).toHaveLength(0);
  await tap('星期日');
  expect(frames[0].config).toMatchObject({
    toValue: 280,
    duration: 300,
    easing: sourceTabEase,
    useNativeDriver: false,
  });
  await Renderer.act(async () => {
    frames[0].value.setValue(170);
  });
  expect(commands().at(-1)).toEqual([{ x: 170, animated: false }]);
  await Renderer.act(async () => {
    frames[0].value.setValue(280);
    frames[0].end?.({ finished: true });
  });
  expect(commands().at(-1)).toEqual([{ x: 280, animated: false }]);
});

test('a page drag follows interpolated clamped neighbors and a settled release centers the new tab', async () => {
  await mount();
  await Renderer.act(async () => {
    pager().props.onScrollBeginDrag();
    pager().props.onScroll(event(2.5 * 320));
  });
  expect(commands().at(-1)).toEqual([{ x: 100, animated: false }]);
  await Renderer.act(async () => {
    pager().props.onScrollEndDrag({
      nativeEvent: {
        contentOffset: { x: 3 * 320 },
        velocity: { x: 0 },
        targetContentOffset: { x: 3 * 320 },
      },
    });
  });
  expect(frames[0].config).toMatchObject({
    toValue: 140,
    duration: 300,
    easing: sourceTabEase,
  });
});

test('manual strip scrolling interrupts only its own motion and the next tap starts from the measured offset', async () => {
  await mount();
  await tap('星期日');
  await Renderer.act(async () => {
    strip().props.onScrollBeginDrag(event(90));
    strip().props.onScroll(event(120));
  });
  expect(frames[0].stop).toHaveBeenCalled();
  expect(frames[1].stop).not.toHaveBeenCalled();
  expect(frames[2].stop).not.toHaveBeenCalled();
  await tap('星期一');
  const start = await new Promise<number>(resolve =>
    frames[3].value.stopAnimation(resolve),
  );
  expect(start).toBe(120);
  expect(frames[3].config).toMatchObject({ toValue: 0, duration: 300 });
});

test('count changes keep manual pixels; geometry preserves normal-range pixels and re-entering scrollable mode centers immediately', async () => {
  await mount();
  await Renderer.act(async () => {
    strip().props.onScrollBeginDrag(event(120));
    strip().props.onScroll(event(120));
    tree!.update(render(2, 320, true));
  });
  expect(frames).toHaveLength(0);
  await Renderer.act(async () => {
    tree!.update(render(2, 400, true));
  });
  expect(commands().at(-1)).toEqual([{ x: 120, animated: false }]);
  await Renderer.act(async () => {
    tree!.update(render(1, 402));
  });
  expect(commands().at(-1)).toEqual([{ x: 0, animated: false }]);
  await Renderer.act(async () => {
    tree!.update(render());
  });
  expect(commands().at(-1)).toEqual([{ x: 60, animated: false }]);
});

test('Source keeps the strip duration300ms while reduced motion makes controller and page durations zero', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true);
  await mount();
  await tap('星期日');
  expect(frames.map(f => f.config.duration)).toEqual([300, 0, 0]);
});
