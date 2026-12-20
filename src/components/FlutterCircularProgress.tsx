import { useEffect } from 'react';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cubic } from '@/theme/source-motion';
import { useThemeColors } from '@/theme/colors';

const pathPeriod = 1333;
const rotationPeriod = 2222;
const cycle = pathPeriod * rotationPeriod;
const side = 24;
const stroke = 2;
const radius = side / 2 - 4 - stroke / 2;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Flutter M3 2024 indeterminate arc. The 24 pt HUD slot includes 4 pt padding. */
export function sourceCircularProgressArc(elapsed: number) {
  'worklet';
  const phase = (elapsed % pathPeriod) / pathPeriod;
  const rotation = (elapsed % rotationPeriod) / rotationPeriod;
  const ease = (value: number) =>
    cubic(Math.min(1, Math.max(0, value)), 0.4, 0, 0.2, 1);
  const head = ease(phase * 2);
  const tail = ease(phase * 2 - 1);
  return {
    start: -Math.PI / 2 + tail * 1.5 * Math.PI +
      rotation * 2 * Math.PI + phase * Math.PI / 2,
    sweep: Math.max((head - tail) * 1.5 * Math.PI, 0.001),
  };
}

function arcPath(elapsed: number) {
  'worklet';
  const { start, sweep } = sourceCircularProgressArc(elapsed);
  const center = side / 2;
  const end = start + sweep;
  const x1 = center + radius * Math.cos(start);
  const y1 = center + radius * Math.sin(start);
  const x2 = center + radius * Math.cos(end);
  const y2 = center + radius * Math.sin(end);
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
}

export function FlutterCircularProgress() {
  const { primary } = useThemeColors();
  const reduced = useReducedMotion();
  const elapsed = useSharedValue(0);
  useEffect(() => {
    elapsed.value = reduced ? pathPeriod / 2 : 0;
    if (!reduced)
      elapsed.value = withRepeat(
        withTiming(cycle, { duration: cycle, easing: Easing.linear }),
        -1,
        false,
      );
    return () => cancelAnimation(elapsed);
  }, [elapsed, reduced]);
  const animatedProps = useAnimatedProps(() => ({ d: arcPath(elapsed.value) }));
  return (
    <Svg width={side} height={side} accessible={false}>
      <AnimatedPath
        animatedProps={animatedProps}
        d={arcPath(reduced ? pathPeriod / 2 : 0)}
        fill="none"
        stroke={primary}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
    </Svg>
  );
}
