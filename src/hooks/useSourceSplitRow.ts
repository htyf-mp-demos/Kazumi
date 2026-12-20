import { useEffect } from 'react';
import {
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import {
  sourceRgba,
  sourceRgbaHex,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';

import {
  SOURCE_SPLIT_ROW_SPATIAL,
  SOURCE_SPLIT_ROW_EFFECTS,
  sourceSplitRowRadius,
} from '@/utils/source-split-row';

function blend(from: SourceRgba, to: SourceRgba, progress: number): SourceRgba {
  'worklet';
  const t = Math.max(0, Math.min(1, progress));
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
    from[3] + (to[3] - from[3]) * t,
  ];
}

/** Source SplitListRow uses an independent spatial spring for each edge and an effects spring for selection. */
export function useSourceSplitRow({
  topRadius = 4,
  bottomRadius = 4,
  selected = false,
  pressed = false,
  focused = false,
  hovered = false,
  enabled = true,
  background,
  disableAnimations = false,
}: {
  topRadius?: number;
  bottomRadius?: number;
  selected?: boolean;
  pressed?: boolean;
  focused?: boolean;
  hovered?: boolean;
  enabled?: boolean;
  background?: string;
  disableAnimations?: boolean;
}) {
  const palette = useThemeColors();
  const reduced = useReducedMotion() || disableAnimations;
  const radius = sourceSplitRowRadius({
    selected,
    enabled,
    pressed,
    focused,
    hovered,
  });
  const toTop = radius ?? topRadius;
  const toBottom = radius ?? bottomRadius;
  const top = useSharedValue(toTop);
  const bottom = useSharedValue(toBottom);
  const selection = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    top.value = reduced ? toTop : withSpring(toTop, SOURCE_SPLIT_ROW_SPATIAL);
  }, [top, toTop, reduced]);
  useEffect(() => {
    bottom.value = reduced
      ? toBottom
      : withSpring(toBottom, SOURCE_SPLIT_ROW_SPATIAL);
  }, [bottom, toBottom, reduced]);
  useEffect(() => {
    const target = selected ? 1 : 0;
    selection.value = reduced
      ? target
      : withSpring(target, SOURCE_SPLIT_ROW_EFFECTS);
  }, [selection, selected, reduced]);
  useEffect(
    () => () => {
      cancelAnimation(top);
      cancelAnimation(bottom);
      cancelAnimation(selection);
    },
    [top, bottom, selection],
  );
  const base = sourceRgba(background ?? palette.surface);
  const selectedColor = sourceRgba(palette.secondaryContainer);
  const surface = useAnimatedStyle(() => ({
    borderTopLeftRadius: Math.max(0, top.value),
    borderTopRightRadius: Math.max(0, top.value),
    borderBottomLeftRadius: Math.max(0, bottom.value),
    borderBottomRightRadius: Math.max(0, bottom.value),
    backgroundColor: sourceRgbaHex(blend(base, selectedColor, selection.value)),
  }));
  return { surface, selection };
}

/** Blends source row content toward the selected container's foreground on the same clock. */
export function useSourceSplitRowColor(
  base: string,
  selection: SharedValue<number>,
) {
  const palette = useThemeColors();
  const from = sourceRgba(base);
  const to = sourceRgba(palette.onSecondaryContainer);
  return useDerivedValue(() => blend(from, to, selection.value));
}
