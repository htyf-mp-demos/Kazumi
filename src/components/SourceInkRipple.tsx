import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Motion, {
  runOnJS,
  runOnUI,
  useAnimatedProps,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  SourceTickerVisibility,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  sourceInkRipple,
  confirmSourceInkRipple,
  cancelSourceInkRipple,
  tickSourceInkRipple,
  sourceInkRipplePaint,
  type SourceInkRipple,
} from '@/utils/source-ink-ripple';
import {
  sourceInkSparkle,
  tickSourceInkSparkle,
  type SourceInkSparkle,
} from '@/utils/source-ink-sparkle';
function androidInk() {
  return require('./SourceInkSparkle') as typeof import('./SourceInkSparkle');
}
type SourceInk = SourceInkRipple | SourceInkSparkle;
const AnimatedCircle = Motion.createAnimatedComponent(Circle);
function Ripple({ id, ink }: { id: number; ink: SharedValue<SourceInk[]> }) {
  const animatedProps = useAnimatedProps(() => {
    const r = ink.value.find(v => v.id === id);
    if (!r || 'mode' in r || r.disposed)
      return { cx: 0, cy: 0, r: 0, opacity: 0, fill: '#000000' };
    const paint = sourceInkRipplePaint(r);
    return {
      cx: paint.cx,
      cy: paint.cy,
      r: paint.r,
      fill: r.color.slice(0, 7),
      opacity: paint.alpha / 255,
    };
  });
  return <AnimatedCircle animatedProps={animatedProps} />;
}
/** Source platform ink: Android InkSparkle, iOS/non-Android InkRipple. Event
 * dispatch, native clocks/JSI and shader/SVG raster still require acceptance.
 * See docs/htyf-migration-gaps.md#ink-sparkle140. */
export function useSourceInkRipple() {
  const reduced = useReducedMotion(),
    nav = useContext(NavigationContext),
    route = useContext(NavigationRouteContext),
    ticker = useContext(SourceTickerVisibility);
  const focused = useSyncExternalStore(
    useCallback(
      listener => {
        if (!nav) return () => {};
        const a = nav.addListener('focus', listener),
          b = nav.addListener('blur', listener);
        return () => {
          a();
          b();
        };
      },
      [nav],
    ),
    useCallback(() => nav?.isFocused() ?? true, [nav]),
    () => true,
  );
  const enabled =
    ticker && nav
      ? ticker.enabled &&
        sourceLocalTickerCurrent(nav, route?.key, ticker.rootKey)
      : focused;
  const ink = useSharedValue<SourceInk[]>([]),
    current = useSharedValue<number | null>(null),
    live = useSharedValue(true),
    visible = useSharedValue(enabled);
  const [ids, setIds] = useState<{ id: number; sparkle: boolean }[]>([]),
    next = useRef(0),
    mounted = useRef(true);
  const remove = useCallback((finished: number[]) => {
    if (mounted.current)
      setIds(old => old.filter(v => !finished.includes(v.id)));
  }, []);
  useEffect(() => {
    visible.value = enabled;
  }, [enabled, visible]);
  useEffect(() => {
    mounted.current = true;
    live.value = true;
    return () => {
      mounted.current = false;
      live.value = false;
      ink.value = [];
    };
  }, [ink, live]);
  useFrameCallback(frame => {
    'worklet';
    if (!live.value || !ink.value.length) return;
    const updated = ink.value.map(r =>
      'mode' in r
        ? tickSourceInkSparkle(r, frame.timestamp, visible.value)
        : tickSourceInkRipple(r, frame.timestamp, visible.value),
    );
    const finished = updated.filter(r => r.disposed).map(r => r.id);
    ink.value = updated.filter(r => !r.disposed);
    if (finished.length) runOnJS(remove)(finished);
  });
  const begin = (
    position: readonly [number, number],
    size: readonly [number, number],
    color: string,
    alpha = 26,
  ) => {
    if (
      ![...position, ...size].every(Number.isFinite) ||
      size[0] <= 0 ||
      size[1] <= 0
    )
      return;
    const id = ++next.current;
    const sparkle = Platform.OS === 'android',
      seed = sparkle ? (__DEV__ ? 1337 : Math.random() * 1000) : 0;
    if (sparkle) androidInk().initializeSourceInkSparkle();
    setIds(old => [...old, { id, sparkle }]);
    runOnUI(
      (
        key: number,
        p: readonly [number, number],
        s: readonly [number, number],
        rgb: string,
        reduce: boolean,
        android: boolean,
        turbulenceSeed: number,
        splashAlpha: number,
      ) => {
        'worklet';
        ink.value = ink.value.map(r =>
          r.id === current.value && !('mode' in r)
            ? cancelSourceInkRipple(r, reduce)
            : r,
        );
        ink.value = [
          ...ink.value,
          android
            ? sourceInkSparkle(
                key,
                p,
                s,
                rgb.slice(0, 7) + splashAlpha.toString(16).padStart(2, '0'),
                turbulenceSeed,
                reduce,
              )
            : sourceInkRipple(key, p, s, rgb, splashAlpha, reduce),
        ];
        current.value = key;
      },
    )(id, position, size, color, reduced, sparkle, seed, alpha);
  };
  const finish = (confirm: boolean) =>
    runOnUI((ok: boolean, reduce: boolean) => {
      'worklet';
      ink.value = ink.value.map(r =>
        r.id === current.value && !('mode' in r)
          ? ok
            ? confirmSourceInkRipple(r, reduce)
            : cancelSourceInkRipple(r, reduce)
          : r,
      );
      current.value = null;
    })(confirm, reduced);
  const updateColor = useCallback(
    (color: string) =>
      runOnUI((rgb: string) => {
        'worklet';
        ink.value = ink.value.map(r =>
          r.id === current.value && !('mode' in r) ? { ...r, color: rgb } : r,
        );
      })(color),
    [ink, current],
  );
  const clear = useCallback(() => {
    ink.value = [];
    current.value = null;
    setIds([]);
  }, [ink, current]);
  const resize = (size: readonly [number, number]) =>
    runOnUI((nextSize: readonly [number, number]) => {
      'worklet';
      // Bounds stay live. iOS center follows size; Android's Vector2 tween
      // retains its constructor center, while resolution/noise follow size.
      ink.value = ink.value.map(r => ({ ...r, size: nextSize }));
    })(size);
  return {
    begin,
    confirm: () => finish(true),
    cancel: () => finish(false),
    updateColor,
    clear,
    resize,
    layer: (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" accessible={false}>
          {ids
            .filter(v => !v.sparkle)
            .map(({ id }) => (
              <Ripple key={id} id={id} ink={ink} />
            ))}
        </Svg>
        {ids
          .filter(v => v.sparkle)
          .map(({ id }) => {
            const { SourceInkSparklePaint } = androidInk();
            return <SourceInkSparklePaint key={id} id={id} ink={ink} />;
          })}
      </View>
    ),
  };
}
