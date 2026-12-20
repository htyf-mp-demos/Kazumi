import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { type ViewProps } from 'react-native';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { cubic } from '@/theme/source-motion';
import { sourcePlayerAnimationDuration } from '@/utils/source-play-pause';
import { useReducedMotion } from '@/hooks/useReducedMotion';
/** One original panel controller shared by scrims/top/bottom/right. Curves are
 * applied at paint; a reversal starts from the raw current linear fraction. */
export function useSourcePlayerPanelMotion(
  visible: boolean,
  disabled: boolean,
) {
  const progress = useSharedValue(visible ? 1 : 0),
    epoch = useSharedValue(0),
    alive = useSharedValue(true),
    reduce = useReducedMotion(),
    requests = useRef({ id: 0 }).current,
    jsAlive = useRef(true),
    [revision, setRevision] = useState(0);
  const finish = useCallback(
    (request: number) => {
      if (jsAlive.current && requests.id === request) setRevision(v => v + 1);
    },
    [requests],
  );
  useEffect(() => {
    jsAlive.current = true;
    alive.value = true;
    return () => {
      jsAlive.current = false;
      requests.id++;
      alive.value = false;
      epoch.value++;
      cancelAnimation(progress);
    };
  }, [alive, epoch, progress, requests]);
  useEffect(() => {
    const target = visible ? 1 : 0,
      request = ++requests.id;
    runOnUI((to: number, off: boolean, reduced: boolean, id: number) => {
      'worklet';
      if (!alive.value || id <= epoch.value) return;
      epoch.value = id;
      cancelAnimation(progress);
      if (off) {
        progress.value = to;
        runOnJS(finish)(id);
        return;
      }
      progress.value = withTiming(
        to,
        {
          duration: sourcePlayerAnimationDuration(
            300,
            progress.value,
            to,
            reduced,
          ),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        done => {
          if (done && alive.value && epoch.value === id) runOnJS(finish)(id);
        },
      );
    })(target, disabled, reduce, request);
  }, [visible, disabled, reduce, progress, epoch, alive, finish, requests]);
  return { progress, revision };
}
/** SlideTransition uses its own laid-out extent, including safe/capsule padding. */
export function SourcePlayerPanelSlide({
  progress,
  axis = 'y',
  direction = 1,
  extent: fixedExtent,
  children,
  style,
  onLayout,
  ...props
}: ViewProps & {
  progress: SharedValue<number>;
  axis?: 'x' | 'y';
  direction?: number;
  extent?: number;
  children: ReactNode;
}) {
  const measured = useSharedValue(fixedExtent ?? 0);
  const animated = useAnimatedStyle(() => {
    const offset =
      direction *
      measured.value *
      (1 - cubic(progress.value, 0.42, 0, 0.58, 1));
    return {
      transform:
        axis === 'x' ? [{ translateX: offset }] : [{ translateY: offset }],
    };
  });
  return (
    <Motion.View
      {...props}
      onLayout={event => {
        if (fixedExtent === undefined)
          measured.value =
            axis === 'x'
              ? event.nativeEvent.layout.width
              : event.nativeEvent.layout.height;
        onLayout?.(event);
      }}
      style={[style, animated]}
    >
      {children}
    </Motion.View>
  );
}
