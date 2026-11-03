import React from 'react';
import Renderer from 'react-test-renderer';
import { FlatList, ScrollView, Text, View } from 'react-native';
import {
  TimelineNestedBody,
  TimelineNestedList,
  TimelineNestedState,
} from '@/components/TimelineNestedScroll';
import type { SourceScrollPosition } from '@/utils/source-nested-scroll';

// Exercise the actual bridge callbacks with deterministic shared values/ticks.
// These adapters cannot verify native gesture arbitration, layout or frames.
const mockShared: { value: any }[] = [];
const mockReactions: {
  prepare: () => any;
  react: (v: any, old: any) => void;
  old: any;
}[] = [];
const mockStyles: (() => any)[] = [];
const mockFrame: { current?: (frame: { timestamp: number }) => void } = {};
const mockScrollTo = jest.fn();
const mockGesture: { current?: Record<string, any> } = {};
jest.mock('react-native-reanimated', () => {
  const R = require('react');
  const RN = require('react-native');
  return {
    __esModule: true,
    default: { View: RN.View },
    runOnJS: (fn: any) => fn,
    runOnUI: (fn: any) => fn,
    scrollTo: (...args: any[]) => mockScrollTo(...args),
    useSharedValue: (initial: any) => {
      const ref = R.useRef(null);
      if (!ref.current) {
        ref.current = { value: initial };
        mockShared.push(ref.current);
      }
      return ref.current;
    },
    useAnimatedRef: () => R.useRef(null),
    useAnimatedStyle: (fn: () => any) => {
      mockStyles.push(fn);
      return fn();
    },
    useAnimatedReaction: (prepare: () => any, react: any) => {
      R.useLayoutEffect(() => {
        const entry = { prepare, react, old: undefined };
        mockReactions.push(entry);
        return () => mockReactions.splice(mockReactions.indexOf(entry), 1);
      }, [prepare, react]);
    },
    useFrameCallback: (fn: any) => {
      mockFrame.current = fn;
    },
  };
});
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: React.PropsWithChildren) => children,
  Gesture: {
    Pan: () => {
      const g: Record<string, any> = {};
      [
        'enabled',
        'activeOffsetY',
        'failOffsetX',
        'onBegin',
        'onStart',
        'onUpdate',
        'onEnd',
        'onFinalize',
      ].forEach(name => {
        g[name] = (value: any) => {
          g[name + 'Value'] = value;
          return g;
        };
      });
      mockGesture.current = g;
      return g;
    },
  },
}));

let tree: Renderer.ReactTestRenderer | null = null;
let visible!: (days: number[]) => void;
const save = jest.fn();
function Fixture({
  enabled = true,
  state = false,
}: {
  enabled?: boolean;
  state?: boolean;
}) {
  return (
    <TimelineNestedBody
      enabled={enabled}
      header={<Text>season</Text>}
      weekHeight={80}
      statePage={state}
      initialOffsets={[0, 0, 0, 0, 0, 0, 0]}
      onOffsets={save}
    >
      {setVisible => {
        visible = setVisible;
        return state ? (
          <TimelineNestedState loading>
            <View />
          </TimelineNestedState>
        ) : (
          <>
            {[0, 1].map(day => (
              <TimelineNestedList key={day} day={day}>
                {binding => (
                  <FlatList
                    ref={binding.ref}
                    testID={`day-${day}`}
                    data={[]}
                    renderItem={() => null}
                    scrollEnabled={!binding.controlled}
                    onContentSizeChange={binding.onContentSizeChange}
                    onLayout={binding.onLayout}
                    onScroll={binding.onNativeScroll}
                    onAccessibilityAction={binding.onAccessibilityAction}
                  />
                )}
              </TimelineNestedList>
            ))}
          </>
        );
      }}
    </TimelineNestedBody>
  );
}
function flush() {
  mockReactions.forEach(entry => {
    const value = entry.prepare();
    if (value !== entry.old) {
      const old = entry.old;
      entry.old = value;
      entry.react(value, old);
    }
  });
}
function positions() {
  const all = mockShared.find(
    s => Array.isArray(s.value) && s.value.length === 8 && s.value[0]?.physics,
  )?.value as SourceScrollPosition[];
  const outer = mockShared.find(s => s.value?.physics === 'clamp')!
    .value as SourceScrollPosition;
  return { all, outer };
}
async function mount(enabled = true, state = false) {
  await Renderer.act(async () => {
    tree = Renderer.create(<Fixture enabled={enabled} state={state} />);
  });
  await Renderer.act(async () => {
    tree!.root
      .findByProps({ testID: 'timeline-nested-viewport' })
      .props.onLayout({ nativeEvent: { layout: { height: 600 } } });
    tree!.root
      .findByProps({ testID: 'timeline-season-header' })
      .props.onLayout({ nativeEvent: { layout: { height: 90 } } });
    tree!.root
      .findAllByType(FlatList)
      .forEach(list => list.props.onContentSizeChange(800, 1000));
    flush();
  });
}
function drag(delta: number) {
  const g = mockGesture.current!;
  g.onBeginValue();
  g.onStartValue({ translationY: 20 });
  g.onUpdateValue({ translationY: 20 + delta });
  flush();
}
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  mockShared.length = 0;
  mockReactions.length = 0;
  mockStyles.length = 0;
  mockScrollTo.mockClear();
  save.mockClear();
  delete mockFrame.current;
});

test('wide drag collapses the measured header, then moves only attached inner positions', async () => {
  await mount();
  expect(
    tree!.root.findAllByType(FlatList).every(n => !n.props.scrollEnabled),
  ).toBe(true);
  await Renderer.act(async () => {
    drag(-120);
  });
  expect(positions().outer.pixels).toBe(90);
  expect(positions().all.map(p => p.pixels)).toEqual([30, 0, 0, 0, 0, 0, 0, 0]);
  expect(positions().all[0]).toMatchObject({ viewport: 600, max: 480 });
  expect(mockScrollTo.mock.calls.some(c => c[2] === 30 && c[3] === false)).toBe(
    true,
  );
  mockScrollTo.mockClear();
  await Renderer.act(async () => {
    tree!.root.findAllByType(FlatList)[0].props.onLayout();
  });
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    0,
    30,
    false,
  );
  await Renderer.act(async () => {
    visible([0, 1]);
    drag(-20);
  });
  expect(
    positions()
      .all.slice(0, 2)
      .map(p => p.pixels),
  ).toEqual([50, 20]);
  await Renderer.act(async () => {
    mockGesture.current!.onEndValue({ translationY: -140, velocityY: -1200 });
    mockFrame.current!({ timestamp: 0 });
    mockFrame.current!({ timestamp: 50 });
    flush();
  });
  expect(positions().outer.pixels).toBe(90);
  expect(positions().all[0].pixels).toBeGreaterThan(50);
  expect(positions().all[1].pixels).toBeGreaterThan(20);
  expect(positions().all[2].pixels).toBe(0);
});

test('semantic scrolling uses Source inner viewport drag semantics and settles bounce', async () => {
  await mount();
  const list = tree!.root.findAllByType(FlatList)[0];
  await Renderer.act(async () => {
    list.props.onAccessibilityAction({
      nativeEvent: { actionName: 'scrollForward' },
    });
    flush();
  });
  expect(positions().outer.pixels).toBe(90);
  expect(positions().all[0].pixels).toBe(318); // 510 * .8 - 90
  await Renderer.act(async () => {
    list.props.onAccessibilityAction({
      nativeEvent: { actionName: 'scrollBackward' },
    });
    flush();
  });
  expect(positions().outer.pixels).toBe(0);
  expect(positions().all[0].pixels).toBe(-72); // 600 * .8 - 318 - 90
  await Renderer.act(async () => {
    for (const timestamp of [0, 16, 100, 500, 2000]) {
      mockFrame.current!({ timestamp });
      flush();
    }
  });
  expect(positions().all[0].pixels).toBe(0);
  expect(save).toHaveBeenLastCalledWith([0, 0, 0, 0, 0, 0, 0]);
});

test('compact lists retain native scrolling and forward saved offsets without nested reactions', async () => {
  await mount(false);
  const list = tree!.root.findAllByType(FlatList)[0];
  expect(list.props.scrollEnabled).toBe(true);
  expect(mockGesture.current!.enabledValue).toBe(false);
  await Renderer.act(async () => {
    list.props.onScroll({ nativeEvent: { contentOffset: { y: 160 } } });
    flush();
  });
  expect(positions().all[0].pixels).toBe(160);
  expect(mockScrollTo).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    tree!.update(<Fixture enabled={false} state />);
    flush();
  });
  await Renderer.act(async () => {
    tree!.root.findByType(ScrollView).props.onScroll({
      nativeEvent: { contentOffset: { y: 120 } },
    });
    flush();
  });
  expect(positions().all[7].pixels).toBe(120);
  expect(mockScrollTo).not.toHaveBeenCalled();
});

test('loading state uses the measured full viewport center and its own inner position', async () => {
  await mount(true, true);
  expect(tree!.root.findByType(ScrollView).props.scrollEnabled).toBe(false);
  expect(mockStyles.at(-1)!()).toEqual({ flex: 1, paddingBottom: 170 });
  await Renderer.act(async () => {
    tree!.root.findByType(ScrollView).props.onContentSizeChange(800, 430);
    drag(-45);
  });
  expect(positions().outer.pixels).toBe(45);
  expect(mockStyles.at(-1)!()).toEqual({ flex: 1, paddingBottom: 125 });
  expect(positions().all[7].viewport).toBe(555);
});
