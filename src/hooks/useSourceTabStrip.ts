import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';
import {
  sourceTabCenteredOffset,
  sourceTabEase,
  sourceTabStripOffset,
} from '@/utils/source-tab-motion';

/** Independent TabBar scroll position. A tab tap animates this position while
 * a PageView drag jumps it to the interpolated neighboring centers. Manually
 * dragging the strip interrupts only its own motion, leaving PageView intact. */
export function useSourceTabStrip({
  scrollView,
  index,
  enabled,
  tabWidth,
  viewport,
  count = 7,
}: {
  scrollView: RefObject<ScrollView | null>;
  index: RefObject<number>;
  enabled: boolean;
  tabWidth: number;
  viewport: number;
  count?: number;
}) {
  const offset = useRef(new Animated.Value(0)).current;
  const last = useRef(0),
    owned = useRef(true),
    wasEnabled = useRef(false);
  const motion = useRef<Animated.CompositeAnimation | null>(null);
  useLayoutEffect(() => {
    const listener = offset.addListener(({ value }) => {
      last.current = value;
      if (owned.current)
        scrollView.current?.scrollTo({ x: value, animated: false });
    });
    return () => {
      offset.removeListener(listener);
      motion.current?.stop();
    };
  }, [offset, scrollView]);
  useLayoutEffect(() => {
    motion.current?.stop();
    owned.current = true;
    // A newly scrollable TabBar creates a position at the selected center.
    // Existing positions retain their pixels across geometry changes, limited
    // to the new normal range. Native overscroll/resize physics remain pending.
    const next = !enabled
      ? 0
      : !wasEnabled.current
        ? sourceTabCenteredOffset(index.current, tabWidth, viewport, count)
        : Math.max(
            0,
            Math.min(Math.max(0, tabWidth * count - viewport), last.current),
          );
    wasEnabled.current = enabled;
    offset.setValue(next);
  }, [offset, index, enabled, tabWidth, viewport, count]);
  const center = useCallback(
    (day: number) => {
      if (!enabled) return;
      motion.current?.stop();
      owned.current = true;
      const target = sourceTabCenteredOffset(day, tabWidth, viewport, count);
      if (last.current === target) {
        offset.setValue(target);
        return;
      }
      // Flutter TabBar uses kTabScrollDuration even when DefaultTabController's
      // page/indicator duration is zero through disableAnimations.
      motion.current = Animated.timing(offset, {
        toValue: target,
        duration: 300,
        easing: sourceTabEase,
        useNativeDriver: false,
      });
      motion.current.start();
    },
    [enabled, tabWidth, viewport, offset, count],
  );
  const follow = useCallback(
    (day: number, value: number) => {
      if (!enabled) return;
      motion.current?.stop();
      owned.current = true;
      offset.setValue(
        sourceTabStripOffset(day, value, tabWidth, viewport, count),
      );
    },
    [enabled, tabWidth, viewport, offset, count],
  );
  const onScrollBeginDrag = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      motion.current?.stop();
      owned.current = false;
      offset.setValue(event.nativeEvent.contentOffset.x);
    },
    [offset],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!owned.current) offset.setValue(event.nativeEvent.contentOffset.x);
    },
    [offset],
  );
  const onLayout = useCallback(
    () => scrollView.current?.scrollTo({ x: last.current, animated: false }),
    [scrollView],
  );
  return {
    center,
    follow,
    onScrollBeginDrag,
    onScroll,
    onLayout,
    scrollEventThrottle: 16,
  };
}
