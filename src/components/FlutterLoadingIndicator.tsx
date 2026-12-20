import {
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { View, type ActivityIndicatorProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  SourceTickerVisibility,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
import {
  loadingShapeMotion,
  loadingShapePath,
  LOADING_CLOCK_MS,
} from '@/components/loading-shape';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';
const AnimatedPath = Animated.createAnimatedComponent(Path);
const initialPath = loadingShapePath(0);
/** Source Material 3 Expressive loading painter, retaining elapsed time while hidden. */
export function FlutterLoadingIndicator({
  size = 48,
  color,
  style,
  animating = true,
  hidesWhenStopped = true,
  accessibilityLabel = '加载中',
  ...props
}: ActivityIndicatorProps) {
  useThemeColors();
  const side = typeof size === 'number' ? size : size === 'small' ? 20 : 48;
  const reduced = useReducedMotion(),
    navigation = useContext(NavigationContext);
  const route = useContext(NavigationRouteContext),
    ticker = useContext(SourceTickerVisibility);
  const nativeFocused = useSyncExternalStore(
    useCallback(
      listener => {
        if (!navigation) return () => {};
        const focus = navigation.addListener('focus', listener),
          blur = navigation.addListener('blur', listener);
        return () => {
          focus();
          blur();
        };
      },
      [navigation],
    ),
    useCallback(() => navigation?.isFocused() ?? true, [navigation]),
    () => true,
  );
  const focused =
    ticker && navigation
      ? ticker.enabled &&
        sourceLocalTickerCurrent(navigation, route?.key, ticker.rootKey)
      : nativeFocused;
  const elapsed = useSharedValue(0);
  useEffect(() => {
    if (!reduced && focused && animating) {
      const remainder = LOADING_CLOCK_MS - elapsed.value;
      elapsed.value = withSequence(
        withTiming(LOADING_CLOCK_MS, {
          duration: remainder,
          easing: Easing.linear,
        }),
        withTiming(0, { duration: 0 }),
        withRepeat(
          withTiming(LOADING_CLOCK_MS, {
            duration: LOADING_CLOCK_MS,
            easing: Easing.linear,
          }),
          -1,
          false,
        ),
      );
    }
    return () => cancelAnimation(elapsed);
  }, [elapsed, reduced, focused, animating]);
  const animatedProps = useAnimatedProps(() => ({
    d: loadingShapePath(elapsed.value),
  }));
  const rotation = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${loadingShapeMotion(elapsed.value).degrees % 360}deg` },
    ],
  }));
  if (!animating && hidesWhenStopped) return null;
  return (
    <View
      {...props}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={[{ width: side, height: side }, style]}
    >
      <Animated.View style={[{ width: side, height: side }, rotation]}>
        <Svg width={side} height={side} viewBox="0 0 1 1" accessible={false}>
          <AnimatedPath
            d={initialPath}
            animatedProps={animatedProps}
            fill={color ?? colors.primary}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}
