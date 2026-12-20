import { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useAnimatedRef,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { RangeValueIndicators } from '@/components/RangeValueIndicators';
import { colors, useThemeColors } from '@/theme/colors';
import {
  sourceRangeStep,
  sourceRangeValues,
} from '@/utils/source-range-slider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sourceRangeThumbCenter } from '@/utils/source-range-indicator';
import { cubic } from '@/theme/source-motion';
import {
  SourceRangeGesture,
  SourceRangeInteraction,
  type RangeMotionCommand,
  type RangeThumb,
} from '@/utils/source-range-interaction';

function rangePositionEasing(t: number) {
  'worklet';
  return cubic(t, 0.42, 0, 0.58, 1);
}

/** The source leaves RangeSlider.year2023 unset: its installed framework uses
 * the4pt track/10pt circular thumbs,24pt overlays and75ms discrete positions.
 * Source interaction timers/linear controllers are independent of RNGH callback
 * ownership. Tooltip paths use the Source overlay painter; native arena, root
 * measurement/layer order, glyph/raster and focus acceptance remain open. */
export function SourceRangeSlider({
  min,
  max,
  start,
  end,
  divisions,
  label,
  format,
  onChange,
}: {
  min: number;
  max: number;
  start: number;
  end: number;
  divisions: number;
  label: string;
  format: (value: number) => string;
  onChange: (start: number, end: number) => void;
}) {
  useThemeColors();
  const rtl = I18nManager.isRTL;
  const reduced = useReducedMotion(),
    [width, setWidth] = useState(0),
    [lastThumb, setLastThumb] = useState<RangeThumb | null>(null);
  const a = Math.max(0, Math.min(1, (start - min) / (max - min))),
    b = Math.max(a, Math.min(1, (end - min) / (max - min)));
  const positionA = useSharedValue(a),
    positionB = useSharedValue(b),
    overlay = useSharedValue(0),
    indicator = useSharedValue(0);
  const current = useRef({
    a,
    b,
    width,
    min,
    max,
    divisions,
    onChange,
    reduced,
  });
  current.current = { a, b, width, min, max, divisions, onChange, reduced };
  const thumbs = useRef<(View | null)[]>([null, null]),
    source = useAnimatedRef<View>(),
    interaction = useRef<SourceRangeInteraction | null>(null),
    router = useRef<SourceRangeGesture | null>(null);
  const initialize = () => {
    const animate = (
      name: 'overlay' | 'indicator',
      command: RangeMotionCommand,
    ) => {
      const value = name === 'overlay' ? overlay : indicator;
      value.value = command.from;
      value.value = withTiming(command.to, {
        duration: command.duration,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
    };
    interaction.current = new SourceRangeInteraction({
      values: () => ({
        start: current.current.a,
        end: current.current.b,
        width: current.current.width,
        divisions: current.current.divisions,
      }),
      changed: values => {
        const state = current.current;
        // Source State._handleChanged suppresses an unchanged controlled value.
        if (values[0] !== state.a || values[1] !== state.b)
          state.onChange(
            state.min + values[0] * (state.max - state.min),
            state.min + values[1] * (state.max - state.min),
          );
      },
      focus: thumb => thumbs.current[thumb]?.focus(),
      activity: (_active, last) => setLastThumb(last),
      motion: animate,
      reduced: () => current.current.reduced,
    });
    router.current = new SourceRangeGesture(
      interaction.current,
      () => current.current.width,
    );
  };
  if (interaction.current === null) initialize();
  useEffect(() => {
    positionA.value = withTiming(a, {
      duration: reduced ? 3.75 : 75,
      easing: rangePositionEasing,
      reduceMotion: ReduceMotion.Never,
    });
    positionB.value = withTiming(b, {
      duration: reduced ? 3.75 : 75,
      easing: rangePositionEasing,
      reduceMotion: ReduceMotion.Never,
    });
  }, [a, b, reduced, positionA, positionB]);
  useEffect(() => {
    // React's development effect replay must obtain fresh live timer owners.
    if (interaction.current === null) initialize();
    return () => {
      router.current?.dispose();
      interaction.current?.dispose();
      router.current = null;
      interaction.current = null;
    };
    // Models read current props through the ref and must survive rerenders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const gesture = useMemo(() => {
    const logicalX = (x: number) => rtl ? current.current.width - x : x;
    return Gesture.Race(
      Gesture.Pan()
        .activeOffsetX([-18, 18])
        .failOffsetY([-18, 18])
        .runOnJS(true)
        .onStart(e => router.current?.panStart(logicalX(e.x)))
        .onUpdate(e => router.current?.panUpdate(logicalX(e.x)))
        .onFinalize(() => router.current?.panEnd()),
      Gesture.Tap()
        .maxDistance(18)
        // Flutter TapGestureRecognizer has no500ms long-hold rejection.
        .maxDuration(2_147_483_647)
        .shouldCancelWhenOutside(false)
        .runOnJS(true)
        .onBegin(e => router.current?.down(logicalX(e.x)))
        .onEnd((_e, success) => router.current?.tapEnd(success))
        .onFinalize((_e, success) => {
          if (!success) router.current?.tapEnd(false);
        }),
    );
  }, [rtl]);
  const startThumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: sourceRangeThumbCenter(positionA.value, width, rtl) - 10 },
    ],
  }));
  const endThumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: sourceRangeThumbCenter(positionB.value, width, rtl) - 10 },
    ],
  }));
  const selectedTrack = useAnimatedStyle(() => {
    const start = sourceRangeThumbCenter(positionA.value, width, rtl);
    const end = sourceRangeThumbCenter(positionB.value, width, rtl);
    return {
      start: Math.min(start, end) - 2,
      width: 4 + Math.abs(end - start),
    };
  });
  const overlayStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          sourceRangeThumbCenter(
            lastThumb === 0 ? positionA.value : positionB.value,
            width,
            rtl,
          ) - 24,
      },
      { scale: cubic(overlay.value, 0.4, 0, 0.2, 1) },
    ],
  }));
  const pressedStyle = useAnimatedStyle(() => ({
    shadowRadius: 1 + 5 * cubic(indicator.value, 0.4, 0, 0.2, 1),
    elevation: 1 + 5 * cubic(indicator.value, 0.4, 0, 0.2, 1),
  }));
  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={source}
        collapsable={false}
        onLayout={e => {
          const nextWidth = e.nativeEvent.layout.width;
          current.current.width = nextWidth;
          router.current?.layoutChanged();
          setWidth(nextWidth);
        }}
        style={{ height: 48, justifyContent: 'center', direction: 'ltr' }}
      >
        <View
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.primary + '3d',
          }}
        />
        <Animated.View
          style={[
            {
              position: 'absolute',
              height: 6,
              borderRadius: 2,
              backgroundColor: colors.primary,
            },
            selectedTrack,
          ]}
        />
        {lastThumb !== null ? (
          <Animated.View
            pointerEvents="none"
            testID="range-overlay"
            style={[
              {
                position: 'absolute',
                start: 0,
                top: 0,
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: colors.primary + '1f',
              },
              overlayStyle,
            ]}
          />
        ) : null}
        {width - 52 >= divisions * 6
          ? Array.from({ length: divisions + 1 }, (_, i) => (
              <RangeTick
                key={i}
                fraction={i / divisions}
                width={width}
                rtl={rtl}
                a={positionA}
                b={positionB}
                primary={colors.primary}
                onPrimary={colors.onPrimary}
              />
            ))
          : null}
        {(lastThumb === 0 ? [1, 0] : [0, 1]).map(index => (
          <Animated.View
            key={index}
            ref={(node: View | null) => {
              thumbs.current[index] = node;
            }}
            accessible
            focusable
            accessibilityRole="adjustable"
            accessibilityLabel={`${label}${index === 0 ? '下限' : '上限'}`}
            accessibilityValue={{
              min,
              max,
              now: index === 0 ? start : end,
              text: format(index === 0 ? start : end),
            }}
            accessibilityActions={[
              { name: 'increment' },
              { name: 'decrement' },
            ]}
            onAccessibilityAction={e => {
              const sign =
                e.nativeEvent.actionName === 'increment'
                  ? 1
                  : e.nativeEvent.actionName === 'decrement'
                    ? -1
                    : 0;
              if (sign === 0) return;
              const value = (index === 0 ? a : b) + sign / divisions,
                values = sourceRangeValues(
                  a,
                  b,
                  sourceRangeStep(value, divisions),
                  index as 0 | 1,
                  divisions,
                );
              if (values[0] === a && values[1] === b) return;
              onChange(
                min + values[0] * (max - min),
                min + values[1] * (max - min),
              );
            }}
            style={[
              {
                position: 'absolute',
                top: 14,
                start: 0,
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: colors.primary,
                shadowColor: '#000000',
                shadowOpacity: 0.2,
                shadowRadius: 1,
                shadowOffset: { width: 0, height: 1 },
                elevation: 1,
              },
              lastThumb === index ? pressedStyle : undefined,
              index === 0 ? startThumb : endThumb,
            ]}
          />
        ))}
        <RangeValueIndicators
          source={source}
          a={positionA}
          b={positionB}
          rtl={rtl}
          progress={indicator}
          last={lastThumb}
          labels={[format(start), format(end)]}
        />
      </View>
    </GestureDetector>
  );
}

/** Source ticks use inset track centers, strict between-thumb colors and the
 * current animated positions; density is six points per2pt tick, not three. */
function RangeTick({
  fraction,
  width,
  rtl,
  a,
  b,
  primary,
  onPrimary,
}: {
  fraction: number;
  width: number;
  rtl: boolean;
  a: SharedValue<number>;
  b: SharedValue<number>;
  primary: string;
  onPrimary: string;
}) {
  const x = 26 + fraction * (width - 52);
  const style = useAnimatedStyle(() => ({
    backgroundColor:
      x > sourceRangeThumbCenter(a.value, width) &&
      x < sourceRangeThumbCenter(b.value, width)
        ? onPrimary + '8a'
        : primary + '8a',
  }));
  return (
    <Animated.View
      testID="range-tick"
      style={[
        {
          position: 'absolute',
          start: (rtl ? width - x : x) - 1,
          width: 2,
          height: 2,
          top: 23,
          borderRadius: 1,
        },
        style,
      ]}
    />
  );
}
