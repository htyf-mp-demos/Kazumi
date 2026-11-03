import {
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  runOnUI,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type FrameInfo,
} from 'react-native-reanimated';
import {
  SourceTickerVisibility,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
import { useReducedMotion } from './useReducedMotion';
import {
  sourceButtonMotion,
  retargetSourceButtonMotion,
  tickSourceButtonMotion,
  sourceButtonMotionValue,
  type SourceButtonTextTarget,
} from '@/utils/source-button-motion';
/** Source Material's separate persistent controllers keep clocks/colors on the
 * UI thread. The selected family is published to React for layout. Unmounting
 * or replacing the actual button destroys this owner. */
export function useSourceButtonMotion(
  color: string,
  elevation: number,
  textToken: string,
  iconToken: string,
  textStyle?: SourceButtonTextTarget,
) {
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
  const value = useSharedValue(
      sourceButtonMotion(color, elevation, textToken, iconToken, textStyle),
    ),
    live = useSharedValue(true),
    visible = useSharedValue(enabled),
    generation = useSharedValue(0),
    sequence = useSharedValue(0),
    lastFont = useSharedValue(textStyle?.systemFont ?? false);
  const [systemFont, setSystemFont] = useState(textStyle?.systemFont ?? false);
  const fontOwner = useRef({ live: true, generation: 0, sequence: -1 });
  const publishFont = useCallback(
    (font: boolean, epoch: number, order: number) => {
      const owner = fontOwner.current;
      if (!owner.live || epoch !== owner.generation || order <= owner.sequence)
        return;
      owner.sequence = order;
      setSystemFont(font);
    },
    [],
  );
  useLayoutEffect(() => {
    const owner = fontOwner.current;
    owner.live = true;
    const epoch = ++owner.generation;
    runOnUI(
      (
        c: string,
        e: number,
        t: string,
        i: string,
        r: boolean,
        show: boolean,
        style: SourceButtonTextTarget | undefined,
        id: number,
      ) => {
        'worklet';
        live.value = true;
        visible.value = show;
        generation.value = id;
        value.value = retargetSourceButtonMotion(
          value.value,
          c,
          e,
          t,
          i,
          r,
          style,
        );
        const font = sourceButtonMotionValue(value.value).systemFont;
        lastFont.value = font;
        // A new generation also republishes its current family, so an older
        // queued family change cannot be lost when that generation is rejected.
        runOnJS(publishFont)(font, id, ++sequence.value);
      },
    )(
      color,
      elevation,
      textToken,
      iconToken,
      reduced,
      enabled,
      textStyle,
      epoch,
    );
  }, [
    color,
    elevation,
    textToken,
    iconToken,
    reduced,
    enabled,
    value,
    live,
    visible,
    generation,
    sequence,
    lastFont,
    publishFont,
    textStyle,
  ]);
  useLayoutEffect(() => {
    const owner = fontOwner.current;
    owner.live = true;
    return () => {
      owner.live = false;
      ++owner.generation;
      live.value = false;
    };
  }, [live]);
  const onFrame = useCallback(
    (frame: FrameInfo) => {
      'worklet';
      if (live.value) {
        const next = tickSourceButtonMotion(
          value.value,
          frame.timestamp,
          visible.value,
        );
        if (next !== value.value) value.value = next;
        const font = sourceButtonMotionValue(next).systemFont;
        if (font !== lastFont.value) {
          lastFont.value = font;
          runOnJS(publishFont)(font, generation.value, ++sequence.value);
        }
      }
    },
    [live, value, visible, lastFont, publishFont, generation, sequence],
  );
  useFrameCallback(onFrame);
  const text = useDerivedValue(() => sourceButtonMotionValue(value.value).text),
    icon = useDerivedValue(() => sourceButtonMotionValue(value.value).icon),
    style = useAnimatedStyle(() => ({
      elevation: sourceButtonMotionValue(value.value).elevation,
    }));
  return { text, icon, style, enabled, systemFont };
}
