import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Motion, {
  cancelAnimation,
  Easing as MotionEasing,
  ReduceMotion,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText as Text } from '@/components/FlutterText';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAccessibleNavigation } from '@/hooks/useAccessibleNavigation';
import { useSettingsStore } from '@/stores/settings-store';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { useThemeColors } from '@/theme/colors';
import {
  sourceToastActionLayout,
  sourceToastDismissRelease,
  sourceToastFrame,
} from '@/utils/source-toast-layout';

export type SourceSnackBarProps = {
  message: string;
  duration?: number;
  bottomOffset?: number;
  /** Width of a centered sheet hosting a local ScaffoldMessenger. */
  containerWidth?: number;
  hiding?: boolean;
  actionDisabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onTimeout?: () => void;
  /** 退出完成、无动画的无障碍关闭或滑动完成；调用方负责revision保护。 */
  onDismiss: () => void;
};

/** Source浮动M3提示：250ms入/退、完成后计时、down Dismissible及长action换行。
 * 尺寸为逻辑点，手势速度为逻辑点/秒。请求替换靠父节点key，卸载取消全部动画/计时。
 * TODO(htyf-ui):精确物理阴影、跨页Hero、键盘/大字/读屏设备验收见docs/htyf-migration-gaps.md。
 */
export function SourceSnackBarSurface(props: SourceSnackBarProps) {
  const {
    message,
    duration = 2000,
    bottomOffset = 0,
    containerWidth,
    actionLabel,
    actionDisabled = false,
  } = props;
  const palette = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const containerLeft =
    containerWidth === undefined ? 0 : Math.max(0, (width - containerWidth) / 2);
  const explicitLocalWidth = containerWidth !== undefined && width > 840;
  const horizontalMargin = explicitLocalWidth ? 0 : 15;
  const reduced = useReducedMotion();
  const accessible = useAccessibleNavigation();
  const systemFont = useSettingsStore(s => s.settings.useSystemFont);
  const [entered, setEntered] = useState(false);
  const [localHiding, setLocalHiding] = useState(false);
  const hiding = !!props.hiding || localHiding;
  const [bodyHeight, setBodyHeight] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(
    Keyboard.metrics?.()?.screenY ?? null,
  );
  const latest = useRef(props);
  latest.current = props;
  const live = useRef(true);
  const actionFired = useRef(false);
  const raw = useSharedValue(0);
  const direction = useSharedValue(1);
  const fullHeight = bodyHeight + 15;
  const onEntered = useCallback(() => {
    if (live.current) setEntered(true);
  }, []);
  const onExited = useCallback(() => {
    if (live.current) latest.current.onDismiss();
  }, []);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      cancelAnimation(raw);
    };
  }, [raw]);
  useEffect(() => {
    runOnUI((target: number, reduce: boolean, accessibleExit: boolean) => {
      'worklet';
      cancelAnimation(raw);
      const from = raw.value;
      if (from === 0 || from === 1) direction.value = target > from ? 1 : -1;
      if (target === 0 && accessibleExit) {
        raw.value = 0;
        runOnJS(onExited)();
        return;
      }
      raw.value = withTiming(
        target,
        {
          duration: 250 * Math.abs(target - from) * (reduce ? 0.05 : 1),
          easing: MotionEasing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        done => {
          if (done) {
            if (target === 1) runOnJS(onEntered)();
            else runOnJS(onExited)();
          }
        },
      );
    })(hiding ? 0 : 1, reduced, accessible);
  }, [hiding, reduced, accessible, raw, direction, onEntered, onExited]);
  useEffect(() => {
    if (!entered || hiding) return;
    const timer = setTimeout(() => {
      if (latest.current.onTimeout) latest.current.onTimeout();
      else setLocalHiding(true);
    }, duration);
    return () => clearTimeout(timer);
  }, [entered, hiding, duration]);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow',
      event => setKeyboardTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardTop(null),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const clipStyle = useAnimatedStyle(() => {
    const frame = sourceToastFrame(
      raw.value,
      direction.value === -1,
      accessible,
    );
    return { height: fullHeight * frame.heightFactor, opacity: frame.opacity };
  });
  const metricKey = `${actionLabel ?? ''}:${systemFont}`;
  const [nativeMetric, setNativeMetric] = useState({ key: '', width: 0 });
  const labelWidth =
    actionLabel && !systemFont
      ? measureFlutterTextWidth(actionLabel, 14, 500, 0.1)
      : undefined;
  const layout = sourceToastActionLayout(
    containerWidth ?? width,
    labelWidth ?? (nativeMetric.key === metricKey ? nativeMetric.width : 0),
    !!actionLabel,
    fontScale,
  );
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const drag = useRef(new Animated.Value(0)).current;
  const dragValue = useRef(0);
  const extent = useRef(0);
  const lastTranslation = useRef(0);
  const dragging = useRef(false);
  const moving = useRef(false);
  const gestureConfig = useRef({ height: fullHeight, reduced });
  gestureConfig.current = { height: fullHeight, reduced };
  useEffect(() => {
    const listener = drag.addListener(({ value }) => {
      dragValue.current = Math.max(0, Math.min(1, value));
    });
    return () => {
      drag.stopAnimation();
      drag.removeListener(listener);
    };
  }, [drag]);
  const animateDrag = (
    target: number,
    durationMs?: number,
    velocity?: number,
  ) => {
    moving.current = true;
    const animation =
      velocity === undefined
        ? Animated.timing(drag, {
            toValue: target,
            duration:
              (durationMs ?? 200) * (gestureConfig.current.reduced ? 0.05 : 1),
            easing: Easing.linear,
            useNativeDriver: true,
          })
        : Animated.spring(drag, {
            toValue: target ? 1.01 : -0.01,
            velocity: velocity * (gestureConfig.current.reduced ? 200 : 1),
            stiffness: 500,
            damping: 2 * Math.sqrt(500),
            mass: 1,
            restDisplacementThreshold: 0.01,
            restSpeedThreshold: Number.MAX_VALUE,
            useNativeDriver: true,
          });
    animation.start(({ finished }) => {
      moving.current = false;
      if (finished && live.current) {
        drag.setValue(target);
        if (target) latest.current.onDismiss();
      }
    });
  };
  const gestureMethods = useRef({ animateDrag });
  gestureMethods.current = { animateDrag };
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetY: [-18, 18],
    failOffsetX: [-18, 18],
    cancelsJSResponder: true,
    onActivate: event => {
      const wasMoving = moving.current;
      drag.stopAnimation();
      extent.current = wasMoving
        ? dragValue.current * gestureConfig.current.height
        : 0;
      if (!wasMoving) drag.setValue(0);
      lastTranslation.current = event.translationY;
      dragging.current = true;
    },
    onUpdate: event => {
      if (!dragging.current) return;
      const delta = event.translationY - lastTranslation.current;
      lastTranslation.current = event.translationY;
      if (extent.current + delta > 0) extent.current += delta;
      drag.setValue(
        Math.min(1, extent.current / Math.max(1, gestureConfig.current.height)),
      );
    },
    onDeactivate: event => {
      if (!dragging.current) return;
      dragging.current = false;
      const release = event.canceled
        ? { target: 0, duration: dragValue.current * 200 }
        : sourceToastDismissRelease(
            dragValue.current,
            event.velocityX,
            event.velocityY,
          );
      gestureMethods.current.animateDrag(
        release.target,
        release.duration,
        'velocity' in release ? release.velocity : undefined,
      );
    },
    onFinalize: () => {
      dragging.current = false;
    },
  });
  const action = actionLabel ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={actionLabel}
      accessibilityState={{ disabled: actionDisabled }}
      disabled={actionDisabled}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        if (actionFired.current) return;
        actionFired.current = true;
        latest.current.onAction?.();
        setLocalHiding(true);
      }}
      style={{
        minHeight: 48,
        minWidth: 64,
        marginHorizontal: 8,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            minWidth: 64,
            minHeight: 40,
            paddingHorizontal: layout.paddingHorizontal,
            paddingVertical: layout.paddingVertical,
            justifyContent: 'center',
            alignItems: 'center',
            borderRadius: 999,
            backgroundColor:
              !actionDisabled && (pressed || focused)
                ? palette.inversePrimary + '1a'
                : !actionDisabled && hovered
                  ? palette.inversePrimary + '14'
                  : 'transparent',
          }}
        >
          <Text variant="labelLarge" style={{ color: palette.inversePrimary }}>
            {actionLabel}
          </Text>
        </View>
      )}
    </Pressable>
  ) : null;
  return (
    <Motion.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      accessibilityActions={[{ name: 'dismiss', label: '关闭提示' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'dismiss')
          latest.current.onDismiss();
      }}
      style={[
        {
          position: 'absolute',
          bottom: Math.max(
            insets.bottom + bottomOffset,
            keyboardTop === null ? 0 : height - keyboardTop,
          ),
          left: Math.max(0, insets.left - containerLeft) + horizontalMargin,
          right: Math.max(0, insets.right - containerLeft) + horizontalMargin,
          zIndex: 9500,
          elevation: 9500,
          overflow: 'hidden',
        },
        clipStyle,
      ]}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: fullHeight,
            alignItems: 'center',
            transform: [
              {
                translateY: drag.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, fullHeight],
                  extrapolate: 'clamp',
                }),
              },
            ],
          }}
        >
          <View
            testID="source-toast-body"
            onLayout={event => setBodyHeight(event.nativeEvent.layout.height)}
            style={{
              position: 'absolute',
              bottom: 10,
              width: '100%',
              maxWidth: width > 840 ? 600 : undefined,
              alignSelf: 'center',
              paddingLeft: 16,
              paddingRight: actionLabel ? 0 : 16,
              borderRadius: 4,
              backgroundColor: palette.inverseSurface,
              // RN阴影采用对应elevation6的三层边界；Flutter物理光源像素仍需验收。
              boxShadow: [
                {
                  offsetX: 0,
                  offsetY: 3,
                  blurRadius: 5,
                  spreadDistance: -1,
                  color: '#00000033',
                },
                {
                  offsetX: 0,
                  offsetY: 6,
                  blurRadius: 10,
                  spreadDistance: 0,
                  color: '#00000024',
                },
                {
                  offsetX: 0,
                  offsetY: 1,
                  blurRadius: 18,
                  spreadDistance: 0,
                  color: '#0000001f',
                },
              ],
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text
                variant="bodyMedium"
                style={{
                  color: palette.inverseOnSurface,
                  flex: 1,
                  marginVertical: 14,
                }}
              >
                {message}
              </Text>
              {layout.overflow ? (
                <View style={{ width: layout.barWidth * 0.4 }} />
              ) : (
                action
              )}
            </View>
            {layout.overflow ? (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  paddingBottom: 14,
                }}
              >
                {action}
              </View>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
      {actionLabel && labelWidth === undefined ? (
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', opacity: 0, width: 10000 }}
        >
          <Text
            variant="labelLarge"
            allowFontScaling={false}
            onTextLayout={event => {
              const measured = event.nativeEvent.lines[0]?.width;
              if (measured !== undefined)
                setNativeMetric(old =>
                  old.key === metricKey && old.width === measured
                    ? old
                    : { key: metricKey, width: measured },
                );
            }}
          >
            {actionLabel}
          </Text>
        </View>
      ) : null}
    </Motion.View>
  );
}
