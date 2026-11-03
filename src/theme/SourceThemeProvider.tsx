import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useColorScheme } from 'react-native';
import {
  runOnJS,
  runOnUI,
  useFrameCallback,
  useSharedValue,
  type FrameInfo,
} from 'react-native-reanimated';
import { useSettingsStore } from '@/stores/settings-store';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { materialPalette } from './colors';
import { SourceThemeContext } from './source-theme-context';
import {
  sourceThemeTarget,
  sourceThemeMotion,
  retargetSourceTheme,
  tickSourceTheme,
  sourceThemeValue,
  sourceThemePalette,
  type SourceThemeValue,
} from './source-theme-motion';

/** Source root AnimatedTheme lives above Navigator and all its overlays. Route
 * focus must not mute this owner. The UI clock is shared; RN color projection
 * currently crosses JS/React and requires native frame/performance acceptance. */
export function SourceThemeProvider({ children }: PropsWithChildren) {
  const settings = useSettingsStore(s => s.settings),
    system = useColorScheme(),
    reduced = useReducedMotion();
  const dark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' && system === 'dark');
  const target = useMemo(
    () =>
      sourceThemeTarget(
        materialPalette(settings.themeColor, dark, settings.oledEnhance),
        dark,
        settings.useSystemFont,
      ),
    [settings.themeColor, dark, settings.oledEnhance, settings.useSystemFont],
  );
  const motion = useSharedValue(sourceThemeMotion(target)),
    live = useSharedValue(false),
    generation = useSharedValue(0),
    sequence = useSharedValue(0);
  const [frame, setFrame] = useState(target);
  const owner = useRef({ live: false, generation: 0, sequence: -1 });
  const publish = useCallback(
    (value: SourceThemeValue, epoch: number, order: number) => {
      const current = owner.current;
      if (
        !current.live ||
        epoch !== current.generation ||
        order <= current.sequence
      )
        return;
      current.sequence = order;
      setFrame(value);
    },
    [],
  );
  useLayoutEffect(() => {
    const current = owner.current;
    const epoch = ++current.generation;
    current.live = true;
    runOnUI((next: SourceThemeValue, scale: boolean, id: number) => {
      'worklet';
      live.value = true;
      generation.value = id;
      motion.value = retargetSourceTheme(motion.value, next, scale);
      runOnJS(publish)(sourceThemeValue(motion.value), id, ++sequence.value);
    })(target, reduced, epoch);
    return () => {
      current.live = false;
      ++current.generation;
      runOnUI(() => {
        'worklet';
        live.value = false;
      })();
    };
  }, [target, reduced, motion, live, generation, sequence, publish]);
  const onFrame = useCallback(
    (tick: FrameInfo) => {
      'worklet';
      if (!live.value) return;
      const previous = motion.value,
        next = tickSourceTheme(previous, tick.timestamp);
      if (next === previous) return;
      motion.value = next;
      if (next.clock.value !== previous.clock.value)
        runOnJS(publish)(
          sourceThemeValue(next),
          generation.value,
          ++sequence.value,
        );
    },
    [live, motion, publish, generation, sequence],
  );
  // Reanimated subscribes by callback identity; JS color publications must not
  // tear down and register the native frame owner again on every render.
  useFrameCallback(onFrame);
  const context = useMemo(
    () => ({ raw: frame, palette: sourceThemePalette(frame) }),
    [frame],
  );
  return (
    <SourceThemeContext.Provider value={context}>
      {children}
    </SourceThemeContext.Provider>
  );
}
