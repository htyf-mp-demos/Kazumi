import {
  useCallback,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
} from 'react';
import {
  NavigationContext,
  NavigationRouteContext,
} from '@react-navigation/native';
import {
  runOnUI,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type FrameInfo,
} from 'react-native-reanimated';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { useReducedMotion } from './useReducedMotion';
import {
  SourceTickerVisibility,
  sourceLocalTickerCurrent,
} from '@/navigation/source-ticker-visibility';
import {
  sourceRuleCardDecorations,
  sourceImplicitDecoration,
  retargetSourceDecoration,
  tickSourceDecoration,
  sourceDecorationValue,
  sourceRgbaHex,
  type SourceRuleCardPalette,
} from '@/utils/source-implicit-decoration';

/** Source RuleCard's two AnimatedContainers have separate controllers: outer
 * uses the emphasized curve; the badge uses AnimatedContainer's linear default.
 * Icon/inner Material clip are immediate caller targets. Native clocks/raster
 * remain explicit acceptance boundaries. */
export function useSourceRuleCardDecorations(
  selected: boolean,
  installed: boolean,
  p: SourceRuleCardPalette,
) {
  const { surface, secondary, secondaryContainer, primarySoft } = p;
  const raw = useContext(SourceThemeContext)?.raw.roles;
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
  const targets = sourceRuleCardDecorations(selected, installed, p, raw),
    outer = useSharedValue(sourceImplicitDecoration(targets.outer, true)),
    badge = useSharedValue(sourceImplicitDecoration(targets.badge, false)),
    active = useSharedValue(true),
    visible = useSharedValue(enabled);
  useLayoutEffect(() => {
    runOnUI(
      (
        next: ReturnType<typeof sourceRuleCardDecorations>,
        duration: number,
        show: boolean,
      ) => {
        'worklet';
        active.value = true;
        visible.value = show;
        outer.value = retargetSourceDecoration(
          outer.value,
          next.outer,
          duration,
        );
        badge.value = retargetSourceDecoration(
          badge.value,
          next.badge,
          duration,
        );
      },
    )(
      sourceRuleCardDecorations(
        selected,
        installed,
        {
          surface,
          secondary,
          secondaryContainer,
          primarySoft,
        },
        raw,
      ),
      reduced ? 0 : 220,
      enabled,
    );
  }, [
    selected,
    installed,
    surface,
    secondary,
    secondaryContainer,
    primarySoft,
    raw,
    reduced,
    enabled,
    active,
    visible,
    outer,
    badge,
  ]);
  useLayoutEffect(
    () => () => {
      runOnUI(() => {
        'worklet';
        active.value = false;
      })();
    },
    [active],
  );
  const onFrame = useCallback(
    (frame: FrameInfo) => {
      'worklet';
      if (!active.value) return;
      const a = tickSourceDecoration(
          outer.value,
          frame.timestamp,
          visible.value,
        ),
        b = tickSourceDecoration(badge.value, frame.timestamp, visible.value);
      if (a !== outer.value) outer.value = a;
      if (b !== badge.value) badge.value = b;
    },
    [active, outer, badge, visible],
  );
  useFrameCallback(onFrame);
  const outerStyle = useAnimatedStyle(() => {
    const d = sourceDecorationValue(outer.value);
    return {
      borderColor: sourceRgbaHex(d.border),
      backgroundColor: sourceRgbaHex(d.color),
      borderRadius: d.radius,
    };
  });
  const badgeStyle = useAnimatedStyle(() => {
    const d = sourceDecorationValue(badge.value);
    return { backgroundColor: sourceRgbaHex(d.color), borderRadius: d.radius };
  });
  return { outerStyle, badgeStyle };
}
