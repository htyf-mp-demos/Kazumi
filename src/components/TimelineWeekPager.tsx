import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Animated, Pressable, ScrollView, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { FlutterLabel as Text } from '@/components/FlutterLabel';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSourceTabStrip } from '@/hooks/useSourceTabStrip';
import { colors, useThemeColors } from '@/theme/colors';
import { materialText } from '@/theme/material-text';
import { timelineMetrics } from '@/utils/timeline';
import {
  sourceElasticTabEdges,
  sourceTabPagePlan,
  sourceTabColorWeight,
  sourceTabLabelColor,
  sourceTabEase,
  type SourceTabMotion,
} from '@/utils/source-tab-motion';

const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const originalOrder = [0, 1, 2, 3, 4, 5, 6];
type PageTransition = ReturnType<typeof sourceTabPagePlan> & { token: number };

// Isolate color frames from the retained lists. Each label keeps the same font
// and geometry while the actual glyph color follows Flutter's lerp weight.
const WeekLabel = memo(function WeekLabel({
  index,
  label,
  count,
  position,
  controller,
}: {
  index: number;
  label: string;
  count: string;
  position: Animated.Value;
  controller: RefObject<SourceTabMotion>;
}) {
  useThemeColors();
  const unselected = colors.textSecondary,
    selected = colors.onPrimary;
  const [color, setColor] = useState(
    index === controller.current.index ? selected : unselected,
  );
  const lastValue = useRef(controller.current.index);
  useLayoutEffect(() => {
    const update = (value: number) =>
      setColor(
        sourceTabLabelColor(
          unselected,
          selected,
          sourceTabColorWeight(value, controller.current, index),
        ),
      );
    update(lastValue.current);
    const listener = position.addListener(({ value }) => {
      lastValue.current = value;
      update(value);
    });
    return () => position.removeListener(listener);
  }, [position, controller, index, unselected, selected]);
  return (
    <>
      <Text
        variant="labelLarge"
        numberOfLines={1}
        style={{ fontWeight: '700', color }}
      >
        {label}
      </Text>
      <Text
        variant="labelLarge"
        numberOfLines={1}
        // Source only overrides size/weight inside the labelLarge default:
        // count inherits its0.1spacing and1.43height, not labelSmall's0.5/1.45.
        style={{
          fontSize: materialText.labelSmall.fontSize,
          lineHeight:
            (materialText.labelSmall.fontSize *
              materialText.labelLarge.lineHeight) /
            materialText.labelLarge.fontSize,
          fontWeight: '500',
          color,
        }}
      >
        {count}
      </Text>
    </>
  );
});

/** Seven retained vertical pages share a week tab controller. Taps and horizontal
 * swipes update the same position; inactive pages are excluded from accessibility.
 * Page width uses measured root constraints rather than a host-window guess.
 * Indicator edges, label colors and nonadjacent child swaps follow Flutter.
 * Native timing, touch interruption and ink acceptance remain in the audit. */
export function TimelineWeekPager({
  width,
  height,
  fontScale,
  initialDay,
  today,
  counts,
  loading,
  children,
  stateContent,
  onVisibleDaysChange,
}: {
  width: number;
  height: number;
  fontScale: number;
  initialDay: number;
  today: number | null;
  counts: number[];
  loading: boolean;
  children: (day: number) => ReactNode;
  stateContent?: ReactNode;
  onVisibleDaysChange?: (days: number[]) => void;
}) {
  useThemeColors();
  const reduced = useReducedMotion();
  const metrics = timelineMetrics(width, height, fontScale);
  const [selected, setSelected] = useState(initialDay);
  const [pageOrder, setPageOrder] = useState(originalOrder);
  const [transition, setTransition] = useState<PageTransition | null>(null);
  const orderRef = useRef(originalOrder),
    visibleCallback = useRef(onVisibleDaysChange),
    lastVisible = useRef('');
  visibleCallback.current = onVisibleDaysChange;
  const notifyVisible = useCallback((page: number) => {
    const from = Math.max(0, Math.min(6, Math.floor(page)));
    const to = Math.max(0, Math.min(6, Math.ceil(page)));
    const days =
      from === to
        ? [orderRef.current[from]]
        : [orderRef.current[from], orderRef.current[to]];
    const key = days.join(',');
    if (key !== lastVisible.current) {
      lastVisible.current = key;
      visibleCallback.current?.(days);
    }
  }, []);
  const pager = useRef<ScrollView>(null),
    tabs = useRef<ScrollView>(null),
    position = useRef(new Animated.Value(initialDay)).current,
    pagePosition = useRef(new Animated.Value(initialDay)).current,
    lastPage = useRef(initialDay),
    current = useRef(initialDay),
    token = useRef(0),
    programmatic = useRef(false),
    animation = useRef<Animated.CompositeAnimation | null>(null),
    pageAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const tabWidth = metrics.scrollableWeeks
    ? metrics.minTabWidth + 8
    : (metrics.contentWidth - 8) / 7;
  const strip = useSourceTabStrip({
    scrollView: tabs,
    index: current,
    enabled: metrics.scrollableWeeks,
    tabWidth,
    viewport: Math.max(0, metrics.contentWidth - 8),
  });
  const controller = useRef<SourceTabMotion>({
    index: initialDay,
    previousIndex: initialDay,
    indexIsChanging: false,
  });
  const lastPosition = useRef(initialDay);
  const indicatorLeft = useRef(
    new Animated.Value(initialDay * tabWidth),
  ).current;
  const indicatorRight = useRef(
    new Animated.Value((initialDay + 1) * tabWidth),
  ).current;
  useEffect(() => {
    const updateIndicator = (value: number) => {
      const edges = sourceElasticTabEdges(value, controller.current, tabWidth);
      indicatorLeft.setValue(edges.left);
      indicatorRight.setValue(edges.right);
    };
    updateIndicator(lastPosition.current);
    const listener = position.addListener(({ value }) => {
      lastPosition.current = value;
      updateIndicator(value);
    });
    return () => {
      position.removeListener(listener);
    };
  }, [position, tabWidth, indicatorLeft, indicatorRight]);
  useEffect(() => {
    const listener = pagePosition.addListener(({ value }) => {
      lastPage.current = value;
      notifyVisible(value);
      if (programmatic.current)
        pager.current?.scrollTo({ x: value * width, animated: false });
    });
    pager.current?.scrollTo({ x: lastPage.current * width, animated: false });
    notifyVisible(lastPage.current);
    return () => pagePosition.removeListener(listener);
  }, [pagePosition, width, notifyVisible]);
  useEffect(
    () => () => {
      token.current++;
      animation.current?.stop();
      pageAnimation.current?.stop();
    },
    [],
  );
  useLayoutEffect(() => {
    if (!transition) return;
    // Reordered keyed children have committed before jumping beside the target.
    if (transition.jump !== null) pagePosition.setValue(transition.jump);
    position.setValue(lastPosition.current);
    animation.current = Animated.timing(position, {
      toValue: transition.to,
      duration: reduced || lastPosition.current === transition.to ? 0 : 300,
      easing: sourceTabEase,
      useNativeDriver: false,
    });
    const activeController = controller.current;
    animation.current.start(({ finished }) => {
      if (
        finished &&
        token.current === transition.token &&
        controller.current === activeController
      ) {
        activeController.indexIsChanging = false;
        activeController.completed = true;
        position.setValue(lastPosition.current);
      }
    });
    const finishPage = () => {
      if (token.current !== transition.token) return;
      orderRef.current = originalOrder;
      notifyVisible(lastPage.current);
      setPageOrder(originalOrder);
      setTransition(null);
    };
    if (!transition.animate) {
      pagePosition.setValue(transition.to);
      finishPage();
      return;
    }
    pageAnimation.current = Animated.timing(pagePosition, {
      toValue: transition.to,
      duration: reduced ? 0 : 300,
      easing: sourceTabEase,
      useNativeDriver: false,
    });
    pageAnimation.current.start(finishPage);
  }, [transition, position, pagePosition, reduced, notifyVisible]);
  const select = (day: number) => {
    if (day === current.current) return;
    const nextToken = ++token.current;
    animation.current?.stop();
    pageAnimation.current?.stop();
    programmatic.current = true;
    controller.current = {
      index: day,
      previousIndex: current.current,
      indexIsChanging: true,
    };
    const plan = sourceTabPagePlan(current.current, day, lastPage.current);
    current.current = day;
    strip.center(day);
    setSelected(day);
    orderRef.current = plan.order;
    notifyVisible(plan.from);
    setPageOrder(plan.order);
    setTransition({ ...plan, token: nextToken });
    // Keep ownership until a real drag starts: delayed native scroll events from
    // scrollTo must not drive the animation backwards after the final JS frame.
  };
  const retainedChildren = useRef<ReactNode[]>([]);
  if (!transition || !retainedChildren.current.length)
    retainedChildren.current = weekdays.map((_, day) => children(day));
  const endScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (programmatic.current) return;
    const page = event.nativeEvent.contentOffset.x / Math.max(1, width);
    const day = Math.max(0, Math.min(6, Math.round(page)));
    const changed = current.current !== day;
    controller.current.previousIndex = current.current;
    controller.current.index = day;
    controller.current.indexIsChanging = false;
    controller.current.completed = false;
    current.current = day;
    if (changed) strip.center(day);
    if (!changed || page !== day) strip.follow(day, page);
    lastPage.current = page;
    pagePosition.setValue(page);
    position.setValue(page);
    setSelected(day);
  };
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: metrics.inset, paddingBottom: 16 }}>
        <View
          style={{
            borderRadius: 28,
            backgroundColor: colors.surface,
            padding: 4,
            height: metrics.weekHeight,
          }}
        >
          <ScrollView
            ref={tabs}
            onLayout={strip.onLayout}
            onScrollBeginDrag={strip.onScrollBeginDrag}
            onScroll={strip.onScroll}
            scrollEventThrottle={strip.scrollEventThrottle}
            horizontal
            scrollEnabled={metrics.scrollableWeeks}
            showsHorizontalScrollIndicator={false}
            overScrollMode="never"
          >
            <View style={{ flexDirection: 'row', width: tabWidth * 7 }}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  width: Animated.subtract(indicatorRight, indicatorLeft),
                  borderRadius: 24,
                  backgroundColor: colors.primary,
                  transform: [{ translateX: indicatorLeft }],
                }}
              />
              {weekdays.map((day, index) => (
                <Pressable
                  key={day}
                  accessibilityRole="tab"
                  accessibilityLabel={`星期${day}${today === index ? '，今天' : ''}${loading ? '，加载中' : `，${counts[index] ?? 0}部`}`}
                  accessibilityState={{ selected: index === selected }}
                  onPress={() => select(index)}
                  style={({ pressed }) => ({
                    width: tabWidth,
                    height: metrics.weekHeight - 8,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    paddingBottom: 2,
                    borderRadius: 24,
                    backgroundColor: pressed
                      ? colors.primary + '14'
                      : 'transparent',
                  })}
                >
                  <WeekLabel
                    index={index}
                    label={today === index ? '今天' : `周${day}`}
                    count={loading ? '—' : String(counts[index] ?? 0)}
                    position={position}
                    controller={controller}
                  />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
      {stateContent ?? (
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          scrollEventThrottle={16}
          style={{ flex: 1 }}
          contentContainerStyle={{ height: '100%' }}
          onLayout={() =>
            pager.current?.scrollTo({
              x: lastPage.current * width,
              animated: false,
            })
          }
          onScrollBeginDrag={() => {
            token.current++;
            animation.current?.stop();
            pageAnimation.current?.stop();
            setPageOrder(originalOrder);
            orderRef.current = originalOrder;
            notifyVisible(lastPage.current);
            setTransition(null);
            programmatic.current = false;
            controller.current.indexIsChanging = false;
            controller.current.completed = false;
          }}
          onScroll={event => {
            if (!programmatic.current) {
              const page =
                event.nativeEvent.contentOffset.x / Math.max(1, width);
              lastPage.current = page;
              notifyVisible(page);
              pagePosition.setValue(page);
              // Source updates the selected index during a drag only after
              // crossing a full page; its final scroll-end always rounds.
              const changed = Math.abs(page - current.current) > 1;
              const previousValue = lastPosition.current;
              if (changed) {
                const day = Math.max(0, Math.min(6, Math.round(page)));
                controller.current.previousIndex = current.current;
                controller.current.index = day;
                current.current = day;
                strip.center(day);
                setSelected(day);
              }
              if (changed ? page !== current.current : previousValue !== page)
                strip.follow(current.current, page);
              position.setValue(page);
            }
          }}
          onScrollEndDrag={event => {
            const native = event.nativeEvent;
            const page = native.contentOffset.x / Math.max(1, width);
            // A stationary exact-page release can finish without momentum on
            // RN. Fractional releases still belong to the paging animation.
            if (
              Math.abs(page - Math.round(page)) < 1e-6 &&
              Math.abs(native.velocity?.x ?? 0) < 1e-6 &&
              Math.abs(
                (native.targetContentOffset?.x ?? native.contentOffset.x) -
                  native.contentOffset.x,
              ) < 1e-6
            )
              endScroll(event);
          }}
          onMomentumScrollEnd={endScroll}
        >
          {pageOrder.map(index => (
            <View
              key={weekdays[index]}
              style={{ width, height: '100%' }}
              accessibilityElementsHidden={index !== selected}
              importantForAccessibility={
                index === selected ? 'auto' : 'no-hide-descendants'
              }
            >
              {retainedChildren.current[index]}
            </View>
          ))}
        </Animated.ScrollView>
      )}
    </View>
  );
}
