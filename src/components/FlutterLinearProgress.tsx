import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import { sourceLinearDeterminate } from '@/utils/source-linear-progress';

/** Flutter Material 2024 indeterminate bar: 1800ms, two runners, 4pt gaps and 2pt radii.
 * Source opts into year2023:false in lib/utils/constants.dart. Painter reference:
 * https://github.com/flutter/flutter/blob/master/packages/flutter/lib/src/material/progress_indicator.dart
 * Actual installed Source SDK fingerprint: .htyf-migration/evidence/flutter-reference/sdk-source-fingerprints.json.
 */
export function FlutterLinearProgress({
  accessibilityLabel = '正在测试规则',
  value = null,
}: { accessibilityLabel?: string; value?: number | null } = {}) {
  useThemeColors();
  const phase = useSharedValue(0),
    width = useSharedValue(1);
  const reduced = useReducedMotion();
  useEffect(() => {
    phase.value = reduced ? 900 : 0;
    if (!reduced && value === null)
      phase.value = withRepeat(
        withTiming(1800, { duration: 1800, easing: Easing.linear }),
        -1,
      );
    return () => cancelAnimation(phase);
  }, [phase, reduced, value]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      accessibilityValue={
        value === null
          ? undefined
          : { min: 0, max: 1, now: value, text: `${Math.round(value * 100)}%` }
      }
      onLayout={event => {
        width.value = Math.max(1, event.nativeEvent.layout.width);
      }}
      style={{ height: 4, overflow: value === null ? 'hidden' : 'visible' }}
    >
      {value === null
        ? [0, 1, 2, 3, 4].map(index => (
            <Span key={index} index={index} phase={phase} width={width} />
          ))
        : [0, 1, 2].map(index => (
            <DeterminateSpan
              key={index}
              index={index}
              value={value}
              width={width}
            />
          ))}
    </View>
  );
}
function DeterminateSpan({
  index,
  value,
  width,
}: {
  index: number;
  value: number;
  width: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const geometry = sourceLinearDeterminate(width.value, value),
      span = [geometry.track, geometry.stop, geometry.active][index];
    return {
      left: span?.left ?? 0,
      width: span?.width ?? 0,
      borderRadius: Math.min(2, (span?.width ?? 0) / 2),
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          height: 4,
          borderRadius: 2,
          backgroundColor:
            index === 0 ? colors.secondaryContainer : colors.primary,
        },
        style,
      ]}
    />
  );
}
function Span({
  index,
  phase,
  width,
}: {
  index: number;
  phase: SharedValue<number>;
  width: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const interval = (start: number, duration: number, a: number, c: number) =>
      cubic(
        Math.max(0, Math.min(1, (phase.value - start) / duration)),
        a,
        0,
        c,
        1,
      );
    const h = interval(0, 750, 0.2, 0.8),
      t = interval(333, 750, 0.4, 1),
      j = interval(1000, 567, 0, 0.65),
      k = interval(1267, 533, 0.1, 0.45);
    const gap = 4 / width.value,
      ramp = (x: number) => gap * Math.min(1, Math.max(0, x) / 0.01);
    const ranges = [
      [t, h],
      [k, j],
      [h ? h + ramp(h) : 0, h < 1 - gap ? 1 : 0],
      [j ? j + ramp(j) : 0, t > gap ? (t < 1 ? t - ramp(1 - t) : 1) : 0],
      [0, k > gap ? (k < 1 ? k - ramp(1 - k) : 1) : 0],
    ];
    const [start, end] = ranges[index];
    return {
      left: start * width.value,
      width: Math.max(0, end - start) * width.value,
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          height: 4,
          borderRadius: 2,
          backgroundColor:
            index < 2 ? colors.primary : colors.secondaryContainer,
        },
        style,
      ]}
    />
  );
}
