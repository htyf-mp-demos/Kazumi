import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { historyDismissRelease } from '@/utils/history-dismiss';
import { colors } from '@/theme/colors';
import { AppIcon } from '@/components/AppIcon';

/** Import only the host-shared gesture entry: deep Swipeable imports duplicate native view registration. */
export function HistoryDismissible({
  width,
  enabled,
  shape,
  onDelete,
  children,
}: {
  width: number;
  enabled: boolean;
  shape: ViewStyle;
  onDelete: () => Promise<void>;
  children: ReactNode;
}) {
  const progress = useRef(new Animated.Value(0)).current,
    current = useRef(0),
    extent = useRef(0),
    lastTranslation = useRef(0),
    dragging = useRef(false),
    confirming = useRef(false),
    animating = useRef(false),
    live = useRef(true),
    reduced = useReducedMotion(),
    configuration = useRef({ width, onDelete, reduced });
  configuration.current = { width, onDelete, reduced };
  useEffect(() => {
    live.current = true;
    const listener = progress.addListener(({ value }) => {
      current.current = Math.max(0, Math.min(1, value));
    });
    return () => {
      live.current = false;
      progress.stopAnimation();
      progress.removeListener(listener);
    };
  }, [progress]);
  const animate = (
    target: number,
    duration?: number,
    velocity?: number,
    done?: () => void,
  ) => {
    animating.current = true;
    const animation =
      velocity === undefined
        ? Animated.timing(progress, {
            toValue: target,
            duration:
              (duration ?? 200) * (configuration.current.reduced ? 0.05 : 1),
            easing: Easing.linear,
            useNativeDriver: false,
          })
        : Animated.spring(progress, {
            toValue: target ? 1.01 : -0.01,
            velocity: velocity * (configuration.current.reduced ? 200 : 1),
            stiffness: 500,
            damping: 2 * Math.sqrt(500),
            mass: 1,
            restDisplacementThreshold: 0.01,
            restSpeedThreshold: Number.MAX_VALUE,
            useNativeDriver: false,
          });
    animation.start(({ finished }) => {
      animating.current = false;
      if (finished && live.current) {
        progress.setValue(target);
        done?.();
      }
    });
  };
  const complete = async () => {
    if (confirming.current || !live.current) return;
    confirming.current = true;
    try {
      await configuration.current.onDelete();
    } finally {
      confirming.current = false;
      // Source confirmDismiss always returns false; successful parent writes remove the row.
      if (live.current) animate(0, current.current * 200);
    }
  };
  const methods = useRef({ animate, complete });
  methods.current = { animate, complete };
  const gesture = usePanGesture({
    enabled,
    runOnJS: true,
    activeOffsetX: [-18, 18],
    failOffsetY: [-18, 18],
    cancelsJSResponder: true,
    onActivate: event => {
      if (confirming.current) return;
      const wasAnimating = animating.current;
      progress.stopAnimation();
      extent.current = wasAnimating
        ? -current.current * configuration.current.width
        : 0;
      if (!wasAnimating) progress.setValue(0);
      lastTranslation.current = event.translationX;
      dragging.current = true;
    },
    onUpdate: event => {
      if (!dragging.current || confirming.current) return;
      const delta = event.translationX - lastTranslation.current;
      lastTranslation.current = event.translationX;
      if (extent.current + delta < 0) extent.current += delta;
      progress.setValue(
        Math.min(
          1,
          Math.abs(extent.current) / Math.max(1, configuration.current.width),
        ),
      );
    },
    onDeactivate: event => {
      if (!dragging.current) return;
      dragging.current = false;
      const result = event.canceled
        ? { target: 0, duration: current.current * 200 }
        : historyDismissRelease(
            current.current,
            event.velocityX,
            event.velocityY,
          );
      methods.current.animate(
        result.target,
        result.duration,
        'velocity' in result ? result.velocity : undefined,
        result.target ? () => void methods.current.complete() : undefined,
      );
    },
    onFinalize: () => {
      dragging.current = false;
    },
  });
  return (
    <GestureDetector gesture={gesture}>
      <View style={[shape, { overflow: 'hidden' }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            shape,
            {
              backgroundColor: colors.errorContainer,
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingRight: 24,
              opacity: progress.interpolate({
                inputRange: [0, 0.000001],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              }),
            },
          ]}
        >
          <AppIcon name="delete" color={colors.onErrorContainer} size={24} />
        </Animated.View>
        <Animated.View
          style={{
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -width],
                  extrapolate: 'clamp',
                }),
              },
            ],
          }}
        >
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
