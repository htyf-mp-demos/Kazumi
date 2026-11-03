import React from 'react';
import Renderer from 'react-test-renderer';
import { Animated, ScrollView, Text as MockText, View } from 'react-native';
import { TimelineWeekPager } from '@/components/TimelineWeekPager';
import cases from '../test-support/source-tab-motion/cases.json';
import results from '../test-support/source-tab-motion/results.json';
import labelCases from '../test-support/source-tab-motion/label-cases.json';
import labelResults from '../test-support/source-tab-motion/label-results.json';
import { useSettingsStore } from '@/stores/settings-store';
import { sourceTabEase } from '@/utils/source-tab-motion';

jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));

let tree: Renderer.ReactTestRenderer | undefined;
const frames: {
  value: Animated.Value;
  end?: (result: { finished: boolean }) => void;
  stop: jest.Mock;
  duration?: number;
}[] = [];
let timing: jest.SpyInstance;
beforeEach(() => {
  useSettingsStore.getState().reset();
  timing = jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => {
      expect([0, 300]).toContain(config.duration);
      expect(config.easing).toBe(sourceTabEase);
      const frame = {
        value: value as Animated.Value,
        end: undefined as ((result: { finished: boolean }) => void) | undefined,
        stop: jest.fn(),
        duration: config.duration,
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
  useSettingsStore.getState().reset();
  frames.length = 0;
});
async function mount(onVisibleDaysChange?: (days: number[]) => void) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <TimelineWeekPager
        width={402}
        height={748}
        fontScale={1}
        initialDay={2}
        today={2}
        counts={[1, 2, 3, 4, 5, 6, 7]}
        loading={false}
        onVisibleDaysChange={onVisibleDaysChange}
      >
        {day => <View accessibilityLabel={`day-${day}`} />}
      </TimelineWeekPager>,
    );
  });
  return tree!;
}
async function select(label: string) {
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
function expectEdges(name: string) {
  const i = cases.findIndex(row => row.name === name);
  expect(i).toBeGreaterThanOrEqual(0);
  const indicator = tree!.root.findAll(
    n => n.props.pointerEvents === 'none' && n.props.style?.transform,
  )[0];
  const style = indicator.props.style;
  expect(style.transform[0].translateX.__getValue()).toBeCloseTo(
    results[i].left,
    9,
  );
  expect(style.width.__getValue()).toBeCloseTo(
    results[i].right - results[i].left,
    9,
  );
}

test('tap frames use the Source elastic edges and a stale completion cannot finish a newer tab animation', async () => {
  await mount();
  await select('星期日');
  await Renderer.act(async () => {
    frames[0].value.setValue(4);
  });
  expectEdges('tap/false/2/6/0.5');
  await select('星期二');
  expect(frames[0].stop).toHaveBeenCalled();
  await Renderer.act(async () => {
    frames[0].end?.({ finished: true });
    frames[1].end?.({ finished: true });
    frames[2].value.setValue(3.5);
  });
  expectEdges('tap/false/6/1/0.5');
  expect(timing).toHaveBeenCalledTimes(4);
  expect(
    tree!.root
      .findAll(
        n =>
          n.type === View &&
          typeof n.props.accessibilityLabel === 'string' &&
          /^day-\d$/.test(n.props.accessibilityLabel),
      )
      .map(n => n.props.accessibilityLabel),
  ).toEqual(['day-0', 'day-1', 'day-6', 'day-3', 'day-4', 'day-5', 'day-2']);
  await select('星期二');
  expect(frames).toHaveLength(4);
  await Renderer.act(async () => {
    frames[2].value.setValue(1);
    frames[2].end?.({ finished: true });
  });
  expectEdges('completed/false/6/1');
});

test('a distant tap swaps retained children beside its target and animates only one physical page', async () => {
  const t = await mount();
  const pages = () =>
    t.root.findAll(
      n =>
        typeof n.props.accessibilityLabel === 'string' &&
        /^day-\d$/.test(n.props.accessibilityLabel) &&
        n.type === View,
    );
  await select('星期日');
  expect(pages().map(page => page.props.accessibilityLabel)).toEqual([
    'day-0',
    'day-1',
    'day-5',
    'day-3',
    'day-4',
    'day-2',
    'day-6',
  ]);
  const nativePager = t.root
    .findAllByType(ScrollView)
    .find(n => n.props.pagingEnabled)!;
  const scroll = jest.mocked(nativePager.instance.scrollTo);
  expect(scroll).toHaveBeenLastCalledWith({ x: 5 * 402, animated: false });
  await Renderer.act(async () => {
    frames[0].value.setValue(4);
    frames[1].value.setValue(5.5);
  });
  expectEdges('tap/false/2/6/0.5');
  expect(scroll).toHaveBeenLastCalledWith({ x: 5.5 * 402, animated: false });
  await Renderer.act(async () => {
    frames[0].value.setValue(6);
    frames[0].end?.({ finished: true });
    frames[1].value.setValue(6);
    frames[1].end?.({ finished: true });
  });
  expect(pages().map(page => page.props.accessibilityLabel)).toEqual([
    'day-0',
    'day-1',
    'day-2',
    'day-3',
    'day-4',
    'day-5',
    'day-6',
  ]);
  expect(scroll).toHaveBeenLastCalledWith({ x: 6 * 402, animated: false });
});

test('nested scroll receives physical visible days through nonadjacent swaps and native drags', async () => {
  const visible = jest.fn();
  const t = await mount(visible);
  expect(visible).toHaveBeenLastCalledWith([2]);
  await select('星期日');
  expect(visible).toHaveBeenLastCalledWith([2]);
  await Renderer.act(async () => {
    frames[1].value.setValue(5.5);
  });
  expect(visible).toHaveBeenLastCalledWith([2, 6]);
  await Renderer.act(async () => {
    frames[1].value.setValue(6);
    frames[1].end?.({ finished: true });
  });
  expect(visible).toHaveBeenLastCalledWith([6]);
  const pager = t.root
    .findAllByType(ScrollView)
    .find(n => n.props.pagingEnabled)!;
  await Renderer.act(async () => {
    pager.props.onScrollBeginDrag();
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 4.5 * 402 } } });
  });
  expect(visible).toHaveBeenLastCalledWith([4, 5]);
  const calls = visible.mock.calls.length;
  await Renderer.act(async () => {
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 4.6 * 402 } } });
  });
  expect(visible).toHaveBeenCalledTimes(calls);
});

test('glyph colors follow the Source tap fraction and update at that fraction when the theme changes', async () => {
  const t = await mount();
  const labels = ['周一', '周二', '今天', '周四', '周五', '周六', '周日'];
  const color = (label: string) =>
    t.root.findAll(n => n.type === MockText && n.props.children === label)[0]
      .props.style.color;
  expect(color('今天')).toBe('#ffffff');
  await select('星期日');
  expect(color('今天')).toBe('#ffffff');
  expect(color('周日')).toBe('#424940');
  await Renderer.act(async () => {
    frames[0].value.setValue(4);
  });
  const light = labelCases.findIndex(
    row => row.name === '#424940/tap/false/2/6/0.5',
  );
  expect(light).toBeGreaterThanOrEqual(0);
  expect(labels.map(color)).toEqual(labelResults[light].colors);
  await Renderer.act(async () => {
    useSettingsStore.getState().set('themeMode', 'dark');
  });
  const dark = labelCases.findIndex(
    row => row.name === '#c2c9bd/tap/false/2/6/0.5',
  );
  expect(dark).toBeGreaterThanOrEqual(0);
  expect(labels.map(color)).toEqual(labelResults[dark].colors);
});

test('moving pages keeps their component state and freezes changing content until the warp finishes', async () => {
  let mounted = 0;
  function Day({ day, revision }: { day: number; revision: number }) {
    const [identity] = React.useState(() => ++mounted);
    return (
      <View
        accessibilityLabel={`stateful-${day}`}
        accessibilityValue={{ text: `${identity}/${revision}` }}
      />
    );
  }
  const render = (revision: number) => (
    <TimelineWeekPager
      width={402}
      height={748}
      fontScale={1}
      initialDay={2}
      today={2}
      counts={[1, 2, 3, 4, 5, 6, 7]}
      loading={false}
    >
      {day => <Day day={day} revision={revision} />}
    </TimelineWeekPager>
  );
  await Renderer.act(async () => {
    tree = Renderer.create(render(0));
  });
  const values = () =>
    new Map(
      tree!.root
        .findAll(
          n =>
            n.type === View &&
            typeof n.props.accessibilityLabel === 'string' &&
            /^stateful-\d$/.test(n.props.accessibilityLabel),
        )
        .map(n => [
          n.props.accessibilityLabel,
          n.props.accessibilityValue.text,
        ]),
    );
  const initial = values();
  expect(new Set(initial.values()).size).toBe(7);
  await select('星期日');
  await Renderer.act(async () => {
    tree!.update(render(1));
  });
  expect(values()).toEqual(initial);
  await Renderer.act(async () => {
    frames[0].value.setValue(6);
    frames[0].end?.({ finished: true });
    frames[1].value.setValue(6);
    frames[1].end?.({ finished: true });
  });
  const latest = values();
  expect(latest.size).toBe(7);
  for (const [day, value] of latest) {
    expect(value).toBe(initial.get(day)!.replace('/0', '/1'));
  }
  expect(mounted).toBe(7);
});

test('a tapped page already reached by the drag needs no physical warp or animation', async () => {
  const t = await mount();
  const pager = t.root.findAll(
    n =>
      typeof n.props.onScrollBeginDrag === 'function' &&
      typeof n.props.onMomentumScrollEnd === 'function',
  )[0];
  await Renderer.act(async () => {
    pager.props.onScrollBeginDrag();
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 3 * 402 } } });
  });
  await select('星期四');
  expect(frames).toHaveLength(1);
  expect(frames[0].duration).toBe(0);
  const scroll = t.root
    .findAllByType(ScrollView)
    .find(n => n.props.pagingEnabled)!.instance.scrollTo;
  expect(scroll).toHaveBeenLastCalledWith({ x: 3 * 402, animated: false });
});

test('a settled drag release selects its final page even when there is no momentum callback', async () => {
  const t = await mount();
  const pager = t.root.findAll(
    n =>
      typeof n.props.onScrollBeginDrag === 'function' &&
      typeof n.props.onScrollEndDrag === 'function',
  )[0];
  await Renderer.act(async () => {
    pager.props.onScrollBeginDrag();
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 2.5 * 402 } } });
    pager.props.onScrollEndDrag({
      nativeEvent: { contentOffset: { x: 2.5 * 402 }, velocity: { x: 0 } },
    });
  });
  const selected = () =>
    t.root.findAll(
      n =>
        n.props.accessibilityRole === 'tab' &&
        n.props.accessibilityState.selected &&
        typeof n.props.onPress === 'function',
    )[0].props.accessibilityLabel;
  expect(selected()).toBe('星期三，今天，3部');
  await Renderer.act(async () => {
    pager.props.onScrollEndDrag({
      nativeEvent: {
        contentOffset: { x: 3 * 402 },
        targetContentOffset: { x: 3 * 402 },
        velocity: { x: 0 },
      },
    });
  });
  expect(selected()).toBe('星期四，4部');
  expectEdges('completed/false/2/3');
});

test('a real drag takes over from a tap and day pages retain their accessibility selection', async () => {
  const t = await mount();
  await select('星期日');
  const pager = t.root.findAll(
    n =>
      typeof n.props.onScrollBeginDrag === 'function' &&
      typeof n.props.onMomentumScrollEnd === 'function',
  )[0];
  await Renderer.act(async () => {
    frames[0].value.setValue(4);
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 0 } } });
  });
  expectEdges('tap/false/2/6/0.5');
  await Renderer.act(async () => {
    pager.props.onScrollBeginDrag();
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 5.5 * 402 } } });
  });
  expect(frames[0].stop).toHaveBeenCalled();
  expectEdges('swipe/false/6/-1/0.5');
  await Renderer.act(async () => {
    pager.props.onScroll({ nativeEvent: { contentOffset: { x: 5 * 402 } } });
    pager.props.onMomentumScrollEnd({
      nativeEvent: { contentOffset: { x: 5 * 402 } },
    });
  });
  const selected = t.root.findAll(
    n =>
      n.props.accessibilityRole === 'tab' &&
      n.props.accessibilityState.selected &&
      typeof n.props.onPress === 'function',
  );
  expect(selected).toHaveLength(1);
  expect(selected[0].props.accessibilityLabel).toBe('星期六，6部');
  for (let day = 0; day < 7; day++) {
    const page = t.root.findAllByProps({ accessibilityLabel: `day-${day}` })[0]
      .parent!;
    expect(page.props.accessibilityElementsHidden).toBe(day !== 5);
  }
});
