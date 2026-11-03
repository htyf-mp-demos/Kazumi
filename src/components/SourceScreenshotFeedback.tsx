import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { sourceScreenshotFeedback } from '@/utils/source-player-panel';
const AnimatedPath = Motion.createAnimatedComponent(Path);
/** Source420ms linear feedback, drawn above comments and below controls. */
export function SourceScreenshotFeedback({
  pulse,
  width,
  height,
}: {
  pulse: number;
  width: number;
  height: number;
}) {
  const value = useSharedValue(0);
  useEffect(() => {
    if (!pulse) return;
    cancelAnimation(value);
    value.value = 0;
    value.value = withTiming(1, {
      duration: 420,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.Never,
    });
    return () => cancelAnimation(value);
  }, [pulse, value]);
  const dim = useAnimatedStyle(() => ({
    backgroundColor: `rgba(0,0,0,${sourceScreenshotFeedback(value.value, width, height).dimOpacity})`,
  }));
  const path = useAnimatedProps(() => {
    const f = sourceScreenshotFeedback(value.value, width, height);
    return { d: f.path, strokeWidth: f.strokeWidth, opacity: f.frameOpacity };
  });
  return (
    <View
      testID="source-screenshot-feedback"
      pointerEvents="none"
      accessible={false}
      style={StyleSheet.absoluteFill}
    >
      <Motion.View style={[StyleSheet.absoluteFill, dim]} />
      {width > 0 && height > 0 ? (
        <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
          <AnimatedPath
            animatedProps={path}
            fill="none"
            stroke="#fff"
            strokeLinecap="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}
