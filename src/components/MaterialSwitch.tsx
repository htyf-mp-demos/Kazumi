import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { I18nManager, Pressable } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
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

const reactionEasing = Easing.bezier(0.4, 0, 0.2, 1);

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
  const drag = useRef({ active: false, previousDx: 0, position: 0 });
  const mounted = useRef(false);
  const [settleRevision, settleDrag] = useReducer(revision => revision + 1, 0);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      drag.current.active = false;
      dragging.value = false;
      cancelAnimation(progress);
      cancelAnimation(reaction);
    };
  }, [dragging, progress, reaction]);
  useEffect(() => {
    if (drag.current.active) return;
    forward.value = value;
    progress.value = withTiming(value ? 1 : 0, {
      duration: reduced ? 0 : 300 * Math.abs((value ? 1 : 0) - progress.value),
      easing: Easing.linear,
    });
  }, [value, reduced, progress, forward, settleRevision]);
  const pressed = useCallback((active: boolean) => {
    if (!mounted.current) return;
    reaction.value = withTiming(active ? 1 : 0, {
      duration: current.current.reduced ? 0 : 200,
      easing: reactionEasing,
    });
  }, [reaction]);
  const finishDrag = useCallback((canceled: boolean) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    dragging.value = false;
    pressed(false);
    const next = drag.current.position >= 0.5;
    const state = current.current;
    if (!canceled && !state.disabled && next !== state.value) state.onChange(next);
    // Finish against the controlled value supplied by the next render.
    settleDrag();
  }, [dragging, pressed]);
  useLayoutEffect(() => {
    if (!disabled) return;
    if (drag.current.active) finishDrag(true);
    else pressed(false);
  }, [disabled, finishDrag, pressed]);
  const pan = usePanGesture({
    enabled: !disabled,
    runOnJS: true,
    activeOffsetX: [-18, 18],
    failOffsetY: [-18, 18],
    cancelsJSResponder: true,
    onActivate: event => {
      if (!mounted.current || current.current.disabled) return;
      cancelAnimation(progress);
      drag.current = {
        active: true,
        previousDx: event.translationX,
        position: progress.value,
      };
      dragging.value = true;
      pressed(true);
    },
    onUpdate: event => {
      if (!drag.current.active || current.current.disabled) return;
      const sample = drag.current;
      const delta = event.translationX - sample.previousDx;
      sample.previousDx = event.translationX;
      const direction = I18nManager.isRTL ? -1 : 1;
      sample.position = Math.max(
        0,
        Math.min(1, sample.position + (direction * delta) / 20),
      );
      progress.value = sample.position;
    },
    onDeactivate: event => finishDrag(event.canceled),
    onFinalize: () => finishDrag(true),
  });
  const releasePress = () => {
    if (!drag.current.active) pressed(false);
  };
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
      start: 4 + 16 + position * 20 - width / 2,
      top: 24 - height / 2,
      backgroundColor: interpolateColor(color, [0, 1], [offColor, onColor]),
    };
  });
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        accessible={accessible}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onPress={() => {
          const state = current.current;
          if (mounted.current && !state.disabled && !drag.current.active)
            state.onChange(!state.value);
        }}
        onPressIn={() => {
          if (!current.current.disabled) pressed(true);
        }}
        onPressOut={releasePress}
        onTouchCancel={releasePress}
        onPointerCancel={releasePress}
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
    </GestureDetector>
  );
}
