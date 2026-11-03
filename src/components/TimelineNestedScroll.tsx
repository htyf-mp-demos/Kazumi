import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  FlatList,
  PixelRatio,
  Platform,
  ScrollView,
  View,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import {
  sourceNestedDrag,
  sourceScrollResize,
  type SourceNestedPositions,
  type SourceScrollPosition,
} from '@/utils/source-nested-scroll';
import {
  sourceAdvanceNested,
  sourceNestedBallistic,
  sourceResizeNestedMotion,
  type SourceNestedMotion,
} from '@/utils/source-nested-activity';
import type { BangumiItem } from '@/types/bangumi';

type ContextValue = {
  enabled: boolean;
  enabledValue: SharedValue<boolean>;
  positions: SharedValue<SourceScrollPosition[]>;
  outer: SharedValue<SourceScrollPosition>;
  header: SharedValue<number>;
  viewport: SharedValue<number>;
  weekHeight: number;
  measure: (index: number, height: number) => void;
  nativeOffset: (index: number, value: number) => void;
  semantic: (index: number, forward: boolean) => void;
};
const NestedContext = createContext<ContextValue | null>(null);
function useNested() {
  const value = useContext(NestedContext);
  if (!value) throw Error('Timeline nested provider missing');
  return value;
}
const initialPosition = (
  physics: 'clamp' | 'bounce',
  pixels = 0,
): SourceScrollPosition => ({ pixels, min: 0, max: 0, viewport: 1, physics });

/** Source NestedScrollView ownership: one measured clamped outer header and
 * only the day positions visible in the current horizontal transition. Physics
 * run on the UI thread; each list receives its own inner pixel value. Native
 * input estimation, lifecycle and semantic animation acceptance remain open. */
export function TimelineNestedBody({
  enabled,
  header: headerContent,
  weekHeight,
  statePage,
  initialOffsets,
  onOffsets,
  children,
}: {
  enabled: boolean;
  header: ReactNode;
  weekHeight: number;
  statePage: boolean;
  initialOffsets: number[];
  onOffsets: (offsets: number[]) => void;
  children: (visible: (days: number[]) => void) => ReactNode;
}) {
  const physics = Platform.OS === 'ios' ? 'bounce' : 'clamp';
  const enabledValue = useSharedValue(enabled),
    header = useSharedValue(0),
    viewport = useSharedValue(0);
  const positions = useSharedValue(
    Array.from({ length: 8 }, (_, i) =>
      initialPosition(physics, initialOffsets[i] ?? 0),
    ),
  );
  const outer = useSharedValue(initialPosition('clamp')),
    active = useSharedValue<number[]>([statePage ? 7 : 0]);
  const content = useSharedValue(Array<number>(8).fill(0)),
    motion = useSharedValue<SourceNestedMotion | null>(null);
  const epoch = useSharedValue(-1),
    time = useSharedValue(0),
    held = useSharedValue(false),
    lastY = useSharedValue(0);
  const ratio = PixelRatio.get(),
    minFling = Platform.OS === 'ios' ? 100 : 50;
  const [headerHidden, setHeaderHidden] = useState(false);
  const offsetsCallback = useRef(onOffsets),
    lastDays = useRef([0]),
    stateMode = useRef(statePage);
  offsetsCallback.current = onOffsets;
  stateMode.current = statePage;
  const save = useCallback(
    (values: number[]) => offsetsCallback.current(values.slice(0, 7)),
    [],
  );
  const read = useCallback(() => {
    'worklet';
    return {
      outer: outer.value,
      inner: active.value.map(i => positions.value[i]),
      floatHeader: false,
    } satisfies SourceNestedPositions;
  }, [outer, active, positions]);
  const write = useCallback(
    (state: SourceNestedPositions) => {
      'worklet';
      outer.value = state.outer;
      const all = [...positions.value];
      active.value.forEach((id, i) => {
        all[id] = state.inner[i];
      });
      positions.value = all;
    },
    [outer, positions, active],
  );
  const geometry = useCallback(() => {
    'worklet';
    const before = outer.value,
      current = motion.value;
    const next = {
      ...before,
      max: enabledValue.value ? header.value : 0,
      viewport: Math.max(1, viewport.value),
    };
    next.pixels = sourceScrollResize(
      before,
      next,
      current?.outer?.velocity ?? 0,
    );
    outer.value = next;
    const sourceViewport = Math.max(
      1,
      viewport.value -
        (enabledValue.value ? Math.max(0, header.value - next.pixels) : 0),
    );
    const changed: boolean[] = [];
    const all = positions.value.map((old, id) => {
      const p = {
        ...old,
        viewport: sourceViewport,
        max: Math.max(0, weekHeight + content.value[id] - sourceViewport),
      };
      const index = active.value.indexOf(id),
        v = index < 0 ? 0 : (current?.inner[index]?.velocity ?? 0);
      p.pixels = sourceScrollResize(old, p, v);
      if (index >= 0)
        changed[index] = p.max !== old.max || p.viewport !== old.viewport;
      return p;
    });
    positions.value = all;
    if (current) {
      const outerChanged =
        next.max !== before.max || next.viewport !== before.viewport;
      if (outerChanged || changed.some(Boolean))
        motion.value = sourceResizeNestedMotion(
          read(),
          current,
          time.value,
          outerChanged,
          changed,
        );
    }
  }, [
    outer,
    motion,
    enabledValue,
    header,
    viewport,
    positions,
    active,
    weekHeight,
    content,
    time,
    read,
  ]);
  const begin = useCallback(
    (velocity: number) => {
      'worklet';
      time.value = 0;
      epoch.value = -1;
      motion.value = sourceNestedBallistic(read(), velocity, ratio);
    },
    [time, epoch, motion, read, ratio],
  );
  useLayoutEffect(() => {
    runOnUI((value: boolean) => {
      'worklet';
      if (enabledValue.value !== value) motion.value = null;
      enabledValue.value = value;
      geometry();
    })(enabled);
  }, [enabled, enabledValue, motion, geometry]);
  const setVisible = useCallback(
    (days: number[]) => {
      lastDays.current = days;
      const ids = stateMode.current ? [7] : days;
      runOnUI((next: number[]) => {
        'worklet';
        const old = active.value,
          current = motion.value;
        if (old.join(',') === next.join(',')) return;
        if (current)
          motion.value = {
            ...current,
            inner: next.map(id => {
              const i = old.indexOf(id);
              return i < 0 ? null : current.inner[i];
            }),
          };
        if (outer.value.pixels < outer.value.max) {
          const all = [...positions.value];
          for (const id of next)
            if (!old.includes(id)) all[id] = { ...all[id], pixels: 0 };
          positions.value = all;
        }
        active.value = next;
        geometry();
      })(ids);
    },
    [active, motion, geometry, outer, positions],
  );
  useLayoutEffect(() => setVisible(lastDays.current), [statePage, setVisible]);
  useAnimatedReaction(
    () => header.value > 0 && outer.value.pixels >= header.value,
    (hidden, old) => {
      if (hidden !== old) runOnJS(setHeaderHidden)(hidden);
    },
    [header, outer],
  );
  useFrameCallback(frame => {
    'worklet';
    if (!enabledValue.value || !motion.value || held.value) return;
    if (epoch.value < 0) epoch.value = frame.timestamp;
    time.value = (frame.timestamp - epoch.value) / 1000;
    const next = sourceAdvanceNested(read(), motion.value, time.value);
    write(next.positions);
    motion.value = next.active ? next.motion : null;
    geometry();
    if (!motion.value) runOnJS(save)(positions.value.map(p => p.pixels));
  });
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .activeOffsetY([-18, 18])
        .failOffsetX([-18, 18])
        .onBegin(() => {
          held.value = true;
          motion.value = null;
        })
        .onStart(e => {
          lastY.value = e.translationY;
        })
        .onUpdate(e => {
          const delta = e.translationY - lastY.value;
          lastY.value = e.translationY;
          if (!delta || viewport.value <= 0 || header.value <= 0) return;
          write(sourceNestedDrag(read(), delta));
          geometry();
        })
        .onEnd(e => {
          const v = -e.velocityY;
          const velocity =
            Math.abs(e.translationY) > 18 && Math.abs(v) >= minFling
              ? Math.max(-8000, Math.min(8000, v))
              : 0;
          held.value = false;
          begin(velocity);
          runOnJS(save)(positions.value.map(p => p.pixels));
        })
        .onFinalize((_, success) => {
          if (!success) {
            held.value = false;
            begin(0);
          }
        }),
    [
      enabled,
      held,
      motion,
      lastY,
      viewport,
      header,
      write,
      read,
      geometry,
      begin,
      save,
      positions,
      minFling,
    ],
  );
  const measure = useCallback(
    (id: number, height: number) =>
      runOnUI((index: number, h: number) => {
        'worklet';
        if (content.value[index] === h) return;
        const next = [...content.value];
        next[index] = h;
        content.value = next;
        geometry();
      })(id, height),
    [content, geometry],
  );
  const nativeOffset = useCallback(
    (id: number, value: number) => {
      if (enabled) return;
      runOnUI((index: number, pixels: number) => {
        'worklet';
        const next = [...positions.value];
        next[index] = { ...next[index], pixels };
        positions.value = next;
      })(id, value);
    },
    [enabled, positions],
  );
  const semantic = useCallback(
    (index: number, forward: boolean) =>
      runOnUI((id: number, direction: number) => {
        'worklet';
        // RenderSemanticsGestureHandler sends one drag update of 80% of the
        // source scrollable's size; _DefaultSemanticsGestureDelegate brackets
        // it with drag start/end (zero release velocity). It is not a wheel
        // event, and includes the overlap injector in the inner viewport.
        held.value = false;
        motion.value = null;
        write(
          sourceNestedDrag(
            read(),
            direction * positions.value[id].viewport * 0.8,
          ),
        );
        geometry();
        begin(0);
        runOnJS(save)(positions.value.map(p => p.pixels));
      })(index, forward ? -1 : 1),
    [motion, write, read, held, geometry, begin, save, positions],
  );
  const headerStyle = useAnimatedStyle(() => ({
    height: enabledValue.value
      ? Math.max(0, header.value - outer.value.pixels)
      : 0,
    overflow: 'hidden',
  }));
  const headerContentStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    transform: [{ translateY: -outer.value.pixels }],
  }));
  const value = useMemo(
    () => ({
      enabled,
      enabledValue,
      positions,
      outer,
      header,
      viewport,
      weekHeight,
      measure,
      nativeOffset,
      semantic,
    }),
    [
      enabled,
      enabledValue,
      positions,
      outer,
      header,
      viewport,
      weekHeight,
      measure,
      nativeOffset,
      semantic,
    ],
  );
  return (
    <NestedContext.Provider value={value}>
      <GestureDetector gesture={pan}>
        <View
          testID="timeline-nested-viewport"
          style={{ flex: 1 }}
          onLayout={e => {
            const h = e.nativeEvent.layout.height;
            runOnUI((height: number) => {
              'worklet';
              viewport.value = height;
              geometry();
            })(h);
          }}
        >
          {headerContent ? (
            <Animated.View
              style={headerStyle}
              accessibilityElementsHidden={headerHidden}
              importantForAccessibility={
                headerHidden ? 'no-hide-descendants' : 'auto'
              }
            >
              <Animated.View
                testID="timeline-season-header"
                style={headerContentStyle}
                onLayout={e => {
                  const h = e.nativeEvent.layout.height;
                  runOnUI((height: number) => {
                    'worklet';
                    header.value = height;
                    geometry();
                  })(h);
                }}
              >
                {headerContent}
              </Animated.View>
            </Animated.View>
          ) : null}
          {children(setVisible)}
        </View>
      </GestureDetector>
    </NestedContext.Provider>
  );
}

function semanticAction(
  context: ContextValue,
  index: number,
  event: AccessibilityActionEvent,
) {
  if (!context.enabled) return;
  if (event.nativeEvent.actionName === 'scrollForward')
    context.semantic(index, true);
  else if (event.nativeEvent.actionName === 'scrollBackward')
    context.semantic(index, false);
}
const actions = [
  { name: 'scrollForward', label: '向下滚动' },
  { name: 'scrollBackward', label: '向上滚动' },
];
export function TimelineNestedList({
  day,
  children,
}: {
  day: number;
  children: (binding: {
    ref: AnimatedRef<FlatList<BangumiItem>>;
    controlled: boolean;
    onContentSizeChange: (w: number, h: number) => void;
    onLayout: () => void;
    onNativeScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    accessibilityActions: typeof actions;
    onAccessibilityAction: (event: AccessibilityActionEvent) => void;
  }) => ReactNode;
}) {
  const context = useNested(),
    ref = useAnimatedRef<FlatList<BangumiItem>>();
  const { enabledValue, positions } = context;
  useAnimatedReaction(
    () => (enabledValue.value ? positions.value[day].pixels : null),
    (pixel, old) => {
      if (pixel !== null && pixel !== old) scrollTo(ref, 0, pixel, false);
    },
    [enabledValue, positions, day, ref],
  );
  return children({
    ref,
    controlled: context.enabled,
    onContentSizeChange: (_, h) => context.measure(day, h),
    onLayout: () => {
      if (context.enabled)
        runOnUI(() => {
          'worklet';
          scrollTo(ref, 0, positions.value[day].pixels, false);
        })();
    },
    onNativeScroll: event =>
      context.nativeOffset(day, event.nativeEvent.contentOffset.y),
    accessibilityActions: context.enabled ? actions : [],
    onAccessibilityAction: event => semanticAction(context, day, event),
  });
}
export function TimelineNestedState({
  loading = false,
  children,
}: {
  loading?: boolean;
  children: ReactNode;
}) {
  const context = useNested(),
    ref = useAnimatedRef<ScrollView>();
  const { enabledValue, positions, header, outer, viewport, weekHeight } =
    context;
  useAnimatedReaction(
    () => (enabledValue.value ? positions.value[7].pixels : null),
    (pixel, old) => {
      if (pixel !== null && pixel !== old) scrollTo(ref, 0, pixel, false);
    },
    [enabledValue, positions, ref],
  );
  const padding = useAnimatedStyle(() => {
    const remainder = enabledValue.value
      ? Math.max(0, header.value - outer.value.pixels)
      : 0;
    const contentHeight = viewport.value - remainder - weekHeight;
    return {
      flex: 1,
      paddingBottom: Math.min(
        weekHeight + remainder,
        Math.max(0, contentHeight - 48),
      ),
    };
  });
  return (
    <ScrollView
      ref={ref}
      scrollEnabled={!context.enabled}
      scrollToOverflowEnabled={context.enabled}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={loading ? { flexGrow: 1 } : { padding: 24 }}
      onContentSizeChange={(_, h) => context.measure(7, h)}
      onScroll={event =>
        context.nativeOffset(7, event.nativeEvent.contentOffset.y)
      }
      scrollEventThrottle={16}
      onLayout={() => {
        if (context.enabled)
          runOnUI(() => {
            'worklet';
            scrollTo(ref, 0, positions.value[7].pixels, false);
          })();
      }}
      accessibilityActions={context.enabled ? actions : []}
      onAccessibilityAction={event => semanticAction(context, 7, event)}
    >
      {loading ? (
        <Animated.View style={padding}>{children}</Animated.View>
      ) : (
        children
      )}
    </ScrollView>
  );
}
