import {
  useCallback,
  useLayoutEffect,
  useRef,
  type PropsWithChildren,
} from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Motion, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSourceDialogAction, useSourceDialogRoute } from './SourceDialogRouteContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import { sourceDialogBarrierAlpha } from '@/utils/source-dialog-transition';
import {
  sourceSheetRouteBounds,
  sourceSheetDuration,
  sourceSheetPosition,
} from '@/utils/source-sheet-motion';

/** Source's route and surface are separate animations. Yoga owns the current
 * intrinsic child height; the route translates that same height by percentage.
 * No measured-size state or second snap controller participates in layout. */
export function SourceRouteBottomSheet({
  expanded,
  enableDrag = true,
  heightFactor = 0.88,
  compactLandscapeHeightFactor = 0.9,
  onClose,
  children,
}: PropsWithChildren<{
  expanded: boolean;
  enableDrag?: boolean;
  heightFactor?: number;
  compactLandscapeHeightFactor?: number;
  onClose: () => void;
}>) {
  const route = useSourceDialogRoute(),
    palette = useThemeColors(),
    safe = useSafeAreaInsets(),
    window = useWindowDimensions(),
    reduced = useReducedMotion();
  const fallback = useSharedValue(1),
    progress = route?.progress ?? fallback,
    entrance = useSharedValue(reduced ? 1 : 0),
    height = useSharedValue(0),
    interactive = useSharedValue(true),
    coveredDuringDrag = useSharedValue(false),
    dragging = useSharedValue(false),
    pendingDragDismiss = useSharedValue(false),
    gestureRevision = useSharedValue(0),
    split = useSharedValue(-1);
  const active = route?.isCurrent ?? true,
    reversing = route?.reversing ?? false,
    completeForward = route?.completeForward;
  const canDismiss = active && !reversing;
  const dismiss = useSourceDialogAction(onClose);
  const currentGestureRevision = useRef(0);
  const dismissDrag = useCallback((revision: number) => {
    if (revision === currentGestureRevision.current) dismiss();
  }, [dismiss]);
  useLayoutEffect(() => {
    const revision = ++currentGestureRevision.current;
    gestureRevision.value = revision;
    return () => {
      currentGestureRevision.current = revision + 1;
    };
  }, [active, reversing, gestureRevision]);
  const { width, left, maxHeight } = sourceSheetRouteBounds(
    window,
    safe,
    heightFactor,
    compactLandscapeHeightFactor,
  );
  const finishRef = useRef(completeForward);
  finishRef.current = completeForward;
  const finish = useCallback(() => finishRef.current?.(), []);
  const restore = useCallback(() => {
    'worklet';
    dragging.value = false;
    split.value = progress.value;
    progress.value = withTiming(
      1,
      {
        duration: sourceSheetDuration(progress.value, 1, reduced),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      },
      done => {
        if (done) runOnJS(finish)();
      },
    );
  }, [dragging, split, progress, reduced, finish]);
  useLayoutEffect(() => {
    runOnUI((enabled: boolean, reverse: boolean) => {
      'worklet';
      interactive.value = enabled && !reverse;
      if (!interactive.value && pendingDragDismiss.value) {
        pendingDragDismiss.value = false;
        coveredDuringDrag.value = !reverse;
      }
      if (!interactive.value && dragging.value) {
        // Flutter's ProxyAnimation stays identity when reverse interrupts a
        // drag. Split(1) preserves that mapping while disabling the recognizer.
        split.value = 1;
        dragging.value = false;
        coveredDuringDrag.value = !reverse;
      }
      // Native gesture cancellation when covered has no matching Flutter
      // arena proof. Resume on return so the native adapter cannot strand a
      // partial pose; native cover/arena behavior remains an acceptance item.
      if (interactive.value && coveredDuringDrag.value) {
        coveredDuringDrag.value = false;
        restore();
      }
    })(active, reversing);
    return () => {
      interactive.value = false;
    };
  }, [
    active,
    reversing,
    interactive,
    dragging,
    split,
    coveredDuringDrag,
    pendingDragDismiss,
    restore,
  ]);
  const pan = usePanGesture({
    enabled: enableDrag && active && !reversing,
    activeOffsetY: [-18, 18],
    failOffsetX: [-18, 18],
    onActivate: () => {
      'worklet';
      if (!interactive.value || !(height.value > 0)) return;
      cancelAnimation(progress);
      pendingDragDismiss.value = false;
      dragging.value = true;
    },
    onUpdate: event => {
      'worklet';
      if (!interactive.value || !dragging.value) return;
      if (height.value > 0)
        progress.value = Math.max(
          0,
          Math.min(1, progress.value - event.changeY / height.value),
        );
    },
    onDeactivate: event => {
      'worklet';
      if (!interactive.value || !dragging.value) return;
      if (event.canceled || !(height.value > 0)) {
        restore();
        return;
      }
      dragging.value = false;
      split.value = progress.value;
      if (event.velocityY > 700 || progress.value < 0.5) {
        pendingDragDismiss.value = true;
        runOnJS(dismissDrag)(gestureRevision.value);
      } else restore();
    },
    onFinalize: () => {
      'worklet';
      if (interactive.value && dragging.value) restore();
    },
  });
  const barrier = useAnimatedStyle(() => ({
    backgroundColor: `#000000${sourceDialogBarrierAlpha(progress.value).toString(16).padStart(2, '0')}`,
  }));
  const routeMotion = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: `${(1 - sourceSheetPosition(progress.value, dragging.value, split.value)) * 100}%`,
      },
    ],
  }));
  const surfaceMotion = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - entrance.value) * 200 }],
    opacity: Math.max(0, Math.min(1, entrance.value)),
  }));
  useLayoutEffect(() => {
    // Start alongside the barrier, even when playback stalls JS frame callbacks.
    runOnUI((skip: boolean) => {
      'worklet';
      entrance.value = skip ? 1 : withSpring(1, {
        mass: 1,
        stiffness: 380,
        damping: 2 * 0.8 * Math.sqrt(380),
        overshootClamping: false,
        reduceMotion: ReduceMotion.Never,
      });
    })(reduced);
    return () => cancelAnimation(entrance);
  }, [entrance, reduced]);
  return (
    <Motion.View
      style={[StyleSheet.absoluteFill, barrier]}
      accessibilityViewIsModal={canDismiss}
      onAccessibilityEscape={canDismiss ? dismiss : undefined}
      accessibilityElementsHidden={!canDismiss}
      importantForAccessibility={canDismiss ? 'auto' : 'no-hide-descendants'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="纱罩"
        accessibilityHint="关闭"
        onPress={dismiss}
        style={StyleSheet.absoluteFill}
      />
      <GestureDetector gesture={pan}>
        <Motion.View
          testID="source-route-sheet-anchor"
          style={[
            {
              position: 'absolute',
              bottom: 0,
              left,
              width,
              maxHeight,
              height: expanded ? maxHeight : undefined,
            },
            routeMotion,
          ]}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: -400,
              height: 450,
              backgroundColor: palette.background,
            }}
          />
          <Motion.View
            testID="source-route-sheet-surface"
            onLayout={event => {
              runOnUI((nextHeight: number) => {
                'worklet';
                height.value = nextHeight;
                // A subsequent valid layout must not revive this drag.
                if (!(nextHeight > 0) && interactive.value && dragging.value) {
                  restore();
                }
              })(event.nativeEvent.layout.height);
            }}
            onAccessibilityEscape={dismiss}
            style={[
              {
                maxHeight,
                height: expanded ? maxHeight : undefined,
                flexShrink: 1,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                backgroundColor: palette.background,
                overflow: 'hidden',
              },
              surfaceMotion,
            ]}
          >
            {enableDrag ? (
              <View
                accessible
                accessibilityLabel="关闭"
                accessibilityActions={[{ name: 'dismiss', label: '关闭' }]}
                onAccessibilityAction={event => {
                  if (event.nativeEvent.actionName === 'dismiss') dismiss();
                }}
                style={{
                  height: 48,
                  paddingVertical: 22,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: 32,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: palette.textSecondary,
                  }}
                />
              </View>
            ) : (
              <View style={{ height: 16 }} />
            )}
            <View
              style={{
                flex: expanded ? 1 : undefined,
                flexShrink: 1,
                paddingBottom: safe.bottom,
              }}
            >
              {children}
            </View>
          </Motion.View>
        </Motion.View>
      </GestureDetector>
    </Motion.View>
  );
}
