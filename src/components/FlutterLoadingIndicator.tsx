import {
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { View, type ActivityIndicatorProps } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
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
import { loadingShapePath, LOADING_CYCLE_MS } from '@/components/loading-shape';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';
const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Source seven-shape morph, diagonal fit and one rotation per 4550ms cycle. */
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
  const phase = useSharedValue(0);
  useEffect(() => {
    if (!reduced && focused && animating) {
      const remainder = (1 - phase.value) * LOADING_CYCLE_MS;
      phase.value = withSequence(
        withTiming(1, { duration: remainder, easing: Easing.linear }),
        withTiming(0, { duration: 0 }),
        withRepeat(
          withTiming(1, { duration: LOADING_CYCLE_MS, easing: Easing.linear }),
          -1,
          false,
        ),
      );
    }
    return () => cancelAnimation(phase);
  }, [phase, reduced, focused, animating]);
  const animatedProps = useAnimatedProps(() => ({
    d: loadingShapePath(phase.value),
  }));
  const rotation = useAnimatedStyle(() => ({
    transform: [{ rotate: `${phase.value * 360}deg` }],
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
          <G transform="translate(0.1464466094067262 0.1464466094067262) scale(0.7071067811865475)">
            <AnimatedPath
              d={loadingShapePath(0)}
              animatedProps={animatedProps}
              fill={color ?? colors.primary}
            />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}
