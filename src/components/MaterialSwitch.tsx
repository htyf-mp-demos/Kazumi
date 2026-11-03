import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, Pressable } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { colors, useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Flutter 3.47 M3 Switch: 52×32 track, 60×48 target and 300ms thumb morph. */
export function MaterialSwitch({
  value,
  onChange,
  disabled = false,
  label,
  accessible = true,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label?: string;
  accessible?: boolean;
}) {
  useThemeColors();
  const reduced = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);
  const forward = useSharedValue(true);
  const reaction = useSharedValue(0);
  const dragging = useSharedValue(false);
  const current = useRef({ value, onChange, disabled, reduced });
  current.current = { value, onChange, disabled, reduced };
  const start = useRef(0);
  useEffect(() => {
    if (dragging.value) return;
    forward.value = value;
    progress.value = withTiming(value ? 1 : 0, {
      duration: reduced ? 0 : 300 * Math.abs((value ? 1 : 0) - progress.value),
      easing: Easing.linear,
    });
  }, [value, reduced, progress, forward, dragging]);
  const pressed = (active: boolean) => {
    reaction.value = withTiming(active ? 1 : 0, {
      duration: reduced ? 0 : 200,
      easing: t => cubic(t, 0.4, 0, 0.2, 1),
    });
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          !current.current.disabled &&
          Math.abs(gesture.dx) > 3 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderGrant: () => {
          cancelAnimation(progress);
          start.current = progress.value;
          dragging.value = true;
          reaction.value = 1;
        },
        onPanResponderMove: (_, gesture) => {
          progress.value = Math.max(
            0,
            Math.min(1, start.current + gesture.dx / 20),
          );
        },
        onPanResponderRelease: (_, gesture) => {
          const next =
            Math.abs(gesture.vx) > 0.5 ? gesture.vx > 0 : progress.value >= 0.5;
          dragging.value = false;
          forward.value = next;
          reaction.value = withTiming(0, {
            duration: current.current.reduced ? 0 : 200,
          });
          progress.value = withTiming(next ? 1 : 0, {
            duration: current.current.reduced
              ? 0
              : 300 * Math.abs((next ? 1 : 0) - progress.value),
            easing: Easing.linear,
          });
          if (next !== current.current.value) current.current.onChange(next);
        },
        onPanResponderTerminate: () => {
          dragging.value = false;
          reaction.value = 0;
          progress.value = withTiming(current.current.value ? 1 : 0, {
            duration: 200,
          });
        },
      }),
    [dragging, forward, progress, reaction],
  );
  const inactiveTrack = disabled
    ? colors.surfaceHighest + '1f'
    : colors.surfaceHighest;
  const activeTrack = disabled ? colors.text + '1f' : colors.primary;
  const inactiveThumb = disabled ? colors.text + '61' : colors.outline;
  const activeThumb = disabled ? colors.background : colors.onPrimary;
  const border = disabled ? colors.text + '1f' : colors.outline;
  const trackStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const color = forward.value
      ? cubic(p, 0, 0, 0.58, 1)
      : cubic(p, 0.42, 0, 1, 1);
    return {
      backgroundColor: interpolateColor(
        color,
        [0, 1],
        [inactiveTrack, activeTrack],
      ),
      borderColor: interpolateColor(
        color,
        [0, 1],
        [border, border.slice(0, 7) + '00'],
      ),
    };
  });
  const thumbStyle = useAnimatedStyle(() => {
    const t = progress.value;
    const position = dragging.value
      ? t
      : forward.value
        ? cubic(t, 0.42, 0, 1, 1)
        : cubic(t, 0, 0, 0.58, 1);
    const off = 16 + 12 * reaction.value,
      on = 24 + 4 * reaction.value;
    let width: number, height: number;
    if (forward.value) {
      if (t < 0.11) {
        const u = cubic(t / 0.11, 0.31, 0, 0.56, 1);
        width = off + (34 - off) * u;
        height = off + (22 - off) * u;
      } else if (t < 0.83) {
        const u = cubic((t - 0.11) / 0.72, 0.2, 0, 0, 1);
        width = 34 + (on - 34) * u;
        height = 22 + (on - 22) * u;
      } else {
        width = on;
        height = on;
      }
    } else {
      if (t < 0.17) {
        width = off;
        height = off;
      } else if (t < 0.89) {
        const u = 1 - cubic(1 - (t - 0.17) / 0.72, 0.2, 0, 0, 1);
        width = off + (34 - off) * u;
        height = off + (22 - off) * u;
      } else {
        const u = 1 - cubic(1 - (t - 0.89) / 0.11, 0.31, 0, 0.56, 1);
        width = 34 + (on - 34) * u;
        height = 22 + (on - 22) * u;
      }
    }
    const color = forward.value
      ? cubic(t, 0, 0, 0.58, 1)
      : cubic(t, 0.42, 0, 1, 1);
    const offColor =
      reaction.value > 0 && !disabled ? colors.textSecondary : inactiveThumb;
    const onColor =
      reaction.value > 0 && !disabled ? colors.primarySoft : activeThumb;
    return {
      width,
      height,
      borderRadius: height / 2,
      left: 4 + 16 + position * 20 - width / 2,
      top: 24 - height / 2,
      backgroundColor: interpolateColor(color, [0, 1], [offColor, onColor]),
    };
  });
  return (
    <Pressable
      {...pan.panHandlers}
      accessible={accessible}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      onPressIn={() => pressed(true)}
      onPressOut={() => pressed(false)}
      style={{ width: 60, height: 48 }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 4,
            top: 8,
            width: 52,
            height: 32,
            borderWidth: 2,
            borderRadius: 16,
          },
          trackStyle,
        ]}
      />
      <Animated.View style={[{ position: 'absolute' }, thumbStyle]} />
    </Pressable>
  );
}
