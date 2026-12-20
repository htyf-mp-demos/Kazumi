import { useEffect, useRef } from 'react';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnUI,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import {
  sourcePlayPauseFrames,
  type SourceIconPath,
} from '@/content/source-play-pause';
import {
  sourcePlayPausePath,
  sourcePlayerAnimationDuration,
} from '@/utils/source-play-pause';
import { useReducedMotion } from '@/hooks/useReducedMotion';
const AnimatedPath = Motion.createAnimatedComponent(Path);
function Frame({
  frame,
  value,
}: {
  frame: SourceIconPath;
  value: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => sourcePlayPausePath(frame, value.value));
  return <AnimatedPath fill="#fff" animatedProps={props} />;
}
/** Original PlayPauseIcon: linear300ms,25pt, actual frame geometry, fractional
 * reversal. Page's animation preference is deliberately absent in Source. */
export function SourcePlayPauseIcon({ playing }: { playing: boolean }) {
  const value = useSharedValue(playing ? 1 : 0),
    previous = useRef(playing),
    reduced = useReducedMotion();
  useEffect(() => {
    if (previous.current === playing) return;
    previous.current = playing;
    runOnUI((target: number, reduce: boolean) => {
      'worklet';
      cancelAnimation(value);
      value.value = withTiming(target, {
        duration: sourcePlayerAnimationDuration(300, value.value, target, reduce),
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      });
    })(playing ? 1 : 0, reduced);
  }, [playing, value, reduced]);
  useEffect(() => () => cancelAnimation(value), [value]);
  return (
    <Svg
      testID="source-play-pause-icon"
      width={25}
      height={25}
      viewBox="0 0 48 48"
      accessible={false}
    >
      {sourcePlayPauseFrames.paths.map((frame, index) => (
        <Frame key={index} frame={frame} value={value} />
      ))}
    </Svg>
  );
}
