import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, VirtualizedList, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { sourceTimerFlingVelocity, sourceTimerWheelMotion } from '@/utils/source-timer-wheel-motion';
import { FlutterText } from './FlutterText';
import { useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import Motion, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { sourceRgba, type SourceRgba } from '@/utils/source-implicit-decoration';
import { cubic } from '@/theme/source-motion';

const ITEM_HEIGHT = 52;
const FIELD_HEIGHT = 120;
const FIELD_WIDTH = 100;
const PAGE_COUNT = 100_000;
const pageAt = (_data: null, index: number) => index;
const pageCount = () => PAGE_COUNT;
const maxOffset = (PAGE_COUNT - 1) * ITEM_HEIGHT;
const clampOffset = (y: number) => Math.max(0, Math.min(maxOffset, y));

/** ScrollField uses a repeated virtual list, snapped at its centered 52 pt row. */
export function SourceTimerWheel({
  label,
  count,
  value,
  onChange,
}: {
  label: string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion();
  const scroll = useRef<VirtualizedList<number>>(null);
  const [focused, setFocused] = useState(false);
  const middle = Math.floor(PAGE_COUNT / 2);
  const start = useRef(middle - middle % count + value).current;
  const initialOffset = useRef({ x: 0, y: start * ITEM_HEIGHT }).current;
  const page = useRef(start);
  const destination = useRef<number | null>(null);
  const dragStart = useRef<number | null>(null);
  const held = useRef(false);
  const { scale } = useWindowDimensions();
  const physics = Platform.OS === 'ios' || Platform.OS === 'macos' ? 'bounce' : 'clamp';
  const offset = useRef(start * ITEM_HEIGHT);
  const motion = useRef<{ frame: number } | null>(null);
  const stopMotion = () => {
    if (motion.current) cancelAnimationFrame(motion.current.frame);
    motion.current = null;
    destination.current = null;
  };
  useEffect(() => stopMotion, []);
  const format = (option: number) => String(option).padStart(2, '0');
  const selectPage = (next: number) => {
    if (next === page.current) return;
    page.current = next;
    onChange(next % count);
  };
  const move = (y: number) => {
    const list = scroll.current;
    if (!list) return;
    const next = clampOffset(y);
    offset.current = next;
    list.scrollToOffset({ offset: next, animated: false });
    selectPage(Math.round(next / ITEM_HEIGHT));
  };
  const animate = (sample: (time: number) => { offset: number; done: boolean }) => {
    const animation = { frame: 0 };
    motion.current = animation;
    let started: number | undefined;
    const tick = (timestamp: number) => {
      if (motion.current !== animation || !scroll.current) return;
      started ??= timestamp;
      const next = sample((timestamp - started) / 1000);
      move(next.offset);
      if (next.done) {
        motion.current = null;
        destination.current = null;
      } else {
        animation.frame = requestAnimationFrame(tick);
      }
    };
    animation.frame = requestAnimationFrame(tick);
  };
  const go = (next: number) => {
    if (!scroll.current) return;
    stopMotion();
    held.current = false;
    dragStart.current = null;
    const from = offset.current;
    const end = clampOffset(next * ITEM_HEIGHT);
    if (reduced || from === end) {
      move(end);
      return;
    }
    destination.current = end / ITEM_HEIGHT;
    animate(seconds => {
      const progress = Math.min(1, seconds / 0.25);
      return {
        offset: from + (end - from) * cubic(progress, 0.215, 0.61, 0.355, 1),
        done: progress >= 1,
      };
    });
  };
  const release = (velocity: number) => {
    if (!held.current && dragStart.current === null) return;
    held.current = false;
    dragStart.current = null;
    const landing = sourceTimerWheelMotion(
      offset.current, velocity, maxOffset, scale, physics,
    );
    if (landing.sample(0).done) move(landing.target);
    else animate(landing.sample);
  };
  const drag = useRef({
    hold: () => {},
    start: () => {},
    update: (_translation: number) => {},
    end: (_translation: number, _velocity: number) => {},
    release,
  });
  drag.current = {
    hold: () => {
      if (!motion.current) return;
      stopMotion();
      held.current = true;
    },
    start: () => {
      stopMotion();
      dragStart.current = offset.current;
    },
    update: translation => {
      if (dragStart.current !== null) move(dragStart.current - translation);
    },
    end: (translation, velocity) => {
      drag.current.update(translation);
      release(sourceTimerFlingVelocity(translation, velocity, physics));
    },
    release,
  };
  const pan = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY([-8, 8])
    .failOffsetX([-16, 16])
    .onBegin(() => drag.current.hold())
    .onStart(() => drag.current.start())
    .onUpdate(event => drag.current.update(event.translationY))
    .onEnd((event, success) => {
      if (success) drag.current.end(event.translationY, event.velocityY);
    })
    .onFinalize(() => drag.current.release(0)), []);
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ width: FIELD_WIDTH, height: FIELD_HEIGHT, overflow: 'hidden', borderRadius: 16, backgroundColor: palette.surfaceLowest }}>
        <VirtualizedList
          ref={scroll}
          data={null}
          getItem={pageAt}
          getItemCount={pageCount}
          extraData={value}
          // Mount the clipped previous number in the first batch, but keep
          // zero centered without waiting for a second virtualization pass.
          initialScrollIndex={start - 1}
          contentOffset={initialOffset}
          getItemLayout={(_, index) => ({ index, length: ITEM_HEIGHT, offset: index * ITEM_HEIGHT })}
          keyExtractor={String}
          accessible
          focusable
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          scrollEnabled={false}
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: count - 1, now: value, text: format(value) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName !== 'increment' && actionName !== 'decrement') return;
            go((destination.current ?? page.current) + (actionName === 'increment' ? 1 : -1));
          }}
          showsVerticalScrollIndicator={false}
          // Glyphs extend beyond their 52 pt rows. Clip at the wheel, not at a cell.
          removeClippedSubviews={false}
          contentContainerStyle={{ paddingVertical: (FIELD_HEIGHT - ITEM_HEIGHT) / 2 }}
          renderItem={({ item }) => {
            const selected = item === page.current;
            return (
              <Pressable
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                focusable={false}
                onPress={() => go(item)}
                style={{ height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
              >
                <TimerWheelNumber
                  label={format(item % count)}
                  selected={selected}
                  reduced={reduced}
                />
              </Pressable>
            );
          }}
        />
        {focused ? (
          <View
            testID="source-timer-wheel-focus"
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: 16, borderWidth: 3, borderColor: palette.secondary },
            ]}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
}

function TimerWheelNumber({
  label,
  selected,
  reduced,
}: {
  label: string;
  selected: boolean;
  reduced: boolean;
}) {
  const palette = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const lineBoxHeight = 64 * Math.min(fontScale, 1.3);
  const selection = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    selection.value = reduced
      ? target
      : withSpring(target, {
          stiffness: 800,
          damping: 2 * 0.6 * Math.sqrt(800),
          mass: 1,
          reduceMotion: ReduceMotion.Never,
        });
    return () => cancelAnimation(selection);
  }, [reduced, selected, selection]);
  const from = sourceRgba(palette.outline);
  const to = sourceRgba(palette.text);
  const color = useDerivedValue<SourceRgba>(() => {
    const t = Math.max(0, Math.min(1, selection.value));
    return [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
      from[3] + (to[3] - from[3]) * t,
    ];
  });
  const shape = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, selection.value));
    return { transform: [{ scale: (45 + 12 * t) / 57 }] };
  });
  return (
    <Motion.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          top: (ITEM_HEIGHT - lineBoxHeight) / 2,
          height: lineBoxHeight,
          alignItems: 'center',
          justifyContent: 'center',
        },
        shape,
      ]}
    >
      <FlutterText
        animatedColor={color}
        nativePaint
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        style={{
          width: FIELD_WIDTH,
          textAlign: 'center',
          includeFontPadding: false,
          color: selected ? palette.text : palette.outline,
          fontSize: 57,
          lineHeight: 64,
          letterSpacing: 0,
          fontWeight: selected ? '500' : '400',
        }}
      >
        {label}
      </FlutterText>
    </Motion.View>
  );
}
