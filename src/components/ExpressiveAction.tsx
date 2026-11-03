import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
/** Flutter _ExpressiveAction：按下 150ms 缩到 .97 / 圆角16，松开300ms回弹。 */
export function ExpressiveAction({
  children,
  onPress,
  label,
  color,
  foreground,
  style,
  radius = 28,
  motion = 'tile',
}: PropsWithChildren<{
  onPress: () => void;
  label: string;
  color: string;
  foreground: string;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  motion?: 'tile' | 'button';
}>) {
  const progress = useRef(new Animated.Value(0)).current;
  const shape = useRef(new Animated.Value(0)).current;
  const [pressed, setPressed] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (live) setReduced(value);
    });
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const change = (pressed: boolean) => {
    setPressed(pressed);
    progress.stopAnimation();
    shape.stopAnimation();
    const duration = reduced
      ? 0
      : motion === 'button'
        ? 200
        : pressed
          ? 150
          : 300;
    const cubic =
      motion === 'button'
        ? Easing.bezier(0.4, 0, 0.2, 1)
        : Easing.bezier(0.215, 0.61, 0.355, 1);
    Animated.parallel([
      Animated.timing(progress, {
        toValue: pressed ? 1 : 0,
        duration,
        easing: pressed ? cubic : Easing.bezier(0.175, 0.885, 0.32, 1.275),
        useNativeDriver: false,
      }),
      Animated.timing(shape, {
        toValue: pressed ? 1 : 0,
        duration,
        easing: cubic,
        useNativeDriver: false,
      }),
    ]).start();
  };
  const supplied = StyleSheet.flatten(style);
  const corner = (value: unknown) =>
    shape.interpolate({
      inputRange: [0, 1],
      outputRange: [typeof value === 'number' ? value : radius, 16],
    });
  return (
    <Animated.View
      style={[
        style,
        {
          backgroundColor: color,
          borderRadius: shape.interpolate({
            inputRange: [0, 1],
            outputRange: [radius, 16],
          }),
          borderTopLeftRadius: corner(supplied?.borderTopLeftRadius),
          borderTopRightRadius: corner(supplied?.borderTopRightRadius),
          borderBottomLeftRadius: corner(supplied?.borderBottomLeftRadius),
          borderBottomRightRadius: corner(supplied?.borderBottomRightRadius),
          overflow: 'hidden',
          transform: [
            {
              scale:
                reduced || motion === 'button'
                  ? 1
                  : progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 0.97],
                    }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => change(true)}
        onPressOut={() => change(false)}
        android_ripple={{ color: foreground + '1a' }}
        style={{ flexGrow: 1, justifyContent: 'center' }}
      >
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: foreground,
            opacity: pressed ? 0.1 : 0,
          }}
        />
        {children}
      </Pressable>
    </Animated.View>
  );
}
