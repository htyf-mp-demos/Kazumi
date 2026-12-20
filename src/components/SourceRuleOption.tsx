import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Motion, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import {
  sourceListTileLayout,
  sourceHighlightAlpha,
} from '@/utils/source-list-tile';
type Metric = { height: number; baseline: number };
/** Source InkHighlight controller: restart from retained progress, preserving
 * its first ink color/alpha until the fade-out completes. Ripple remains separate. */
export function useSourceTileHighlight(
  active: boolean,
  endAlpha: number,
  duration: number,
  rgb: string,
) {
  const reduce = useReducedMotion(),
    progress = useSharedValue(0),
    end = useSharedValue(endAlpha),
    exists = useSharedValue(false);
  useEffect(() => {
    runOnUI((target: number, alpha: number, ms: number, reduced: boolean) => {
      'worklet';
      cancelAnimation(progress);
      if (target && !exists.value) {
        exists.value = true;
        end.value = alpha;
      }
      const from = progress.value;
      progress.value = withTiming(
        target,
        {
          duration:
            (Math.round(ms * 1000 * Math.abs(target - from)) / 1000) *
            (reduced ? 0.05 : 1),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        done => {
          if (done && !target) exists.value = false;
        },
      );
    })(active ? 1 : 0, endAlpha, duration, reduce);
  }, [active, endAlpha, duration, reduce, progress, end, exists]);
  useEffect(() => () => cancelAnimation(progress), [progress]);
  return useAnimatedStyle(() => ({
    backgroundColor: `${rgb}${sourceHighlightAlpha(progress.value, end.value).toString(16).padStart(2, '0')}`,
  }));
}
/** Source showRuleAddDialog's M3 ListTile, with explicit paragraph metrics.
 * Highlight controllers are retained; platform ripple/sparkle and native focus
 * traversal remain acceptance work, as with the other default controls. */
export function SourceRuleOption({
  icon,
  title,
  subtitle,
  onPress,
  highlight = false,
}: {
  icon: AppIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
  highlight?: boolean;
}) {
  const palette = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    dark = useKeyboardAppearance() === 'dark';
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const [width, setWidth] = useState(0),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const [native, setNative] = useState<{
    key: string;
    title?: Metric;
    subtitle?: Metric;
  }>({ key: '' });
  const inner = Math.max(0, width - 40),
    textWidth = Math.max(0, inner - 76),
    key = `${system}:${fontScale}:${textWidth}:${title}:${subtitle}`;
  const measured = useMemo(
    () =>
      system
        ? undefined
        : {
            title: measureRuleFieldText(
              title,
              textWidth,
              16 * fontScale,
              1.5,
              0.5 * fontScale,
            ),
            subtitle: measureRuleFieldText(
              subtitle,
              textWidth,
              14 * fontScale,
              1.43,
              0.25 * fontScale,
            ),
          },
    [system, textWidth, fontScale, title, subtitle],
  );
  const local = native.key === key ? native : undefined;
  const th = measured?.title?.height ?? local?.title?.height ?? 24 * fontScale,
    sh =
      measured?.subtitle?.height ??
      local?.subtitle?.height ??
      20.02 * fontScale;
  const layout = sourceListTileLayout({
    width: inner,
    titleHeight: th,
    subtitleHeight: sh,
    titleBaseline: measured?.title?.baseline ?? local?.title?.baseline,
    subtitleBaseline: measured?.subtitle?.baseline ?? local?.subtitle?.baseline,
  });
  const pressed = useSourceTileHighlight(
      down,
      dark ? 64 : 102,
      200,
      dark ? '#cccccc' : '#bcbcbc',
    ),
    hoverStyle = useSourceTileHighlight(
      hover,
      10,
      50,
      dark ? '#ffffff' : '#000000',
    ),
    focusStyle = useSourceTileHighlight(
      focus,
      31,
      50,
      dark ? '#ffffff' : '#000000',
    );
  const record = (
    which: 'title' | 'subtitle',
    lines: { height: number; ascender: number; y: number }[],
  ) => {
    if (!lines.length) return;
    const metric = {
      height: Math.max(...lines.map(l => l.y + l.height)),
      baseline: lines[0].y + lines[0].ascender,
    };
    setNative(old =>
      old.key === key &&
      old[which]?.height === metric.height &&
      old[which]?.baseline === metric.baseline
        ? old
        : { ...(old.key === key ? old : {}), key, [which]: metric },
    );
  };
  const left = 16;
  return (
    <View
      style={{
        marginBottom: 4,
        borderRadius: highlight ? 20 : 12,
        overflow: 'hidden',
        backgroundColor: highlight
          ? palette.secondaryContainer
          : palette.surface,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        onPress={onPress}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onTouchCancel={() => setDown(false)}
        onPointerCancel={() => setDown(false)}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        testID={`rule-option-${icon}`}
        style={{ height: layout.size[1] }}
      >
        <Motion.View
          pointerEvents="none"
          testID="rule-option-hover"
          style={[StyleSheet.absoluteFill, hoverStyle]}
        />
        <Motion.View
          pointerEvents="none"
          testID="rule-option-focus"
          style={[StyleSheet.absoluteFill, focusStyle]}
        />
        <Motion.View
          pointerEvents="none"
          testID="rule-option-pressed"
          style={[StyleSheet.absoluteFill, pressed]}
        />
        <View
          testID="rule-option-leading"
          style={{
            position: 'absolute',
            left: left + layout.leading!.offset[0],
            top: layout.leading!.offset[1],
          }}
        >
          <AppIcon name={icon} size={24} color={palette.textSecondary} />
        </View>
        <FlutterText
          testID="rule-option-title"
          variant="bodyLarge"
          style={{
            position: 'absolute',
            left: left + layout.title.offset[0],
            top: layout.title.offset[1],
            width: layout.textWidth,
            color: palette.text,
          }}
          onTextLayout={e => {
            if (!measured?.title?.baseline)
              record('title', e.nativeEvent.lines);
          }}
        >
          {title}
        </FlutterText>
        <FlutterText
          testID="rule-option-subtitle"
          variant="bodyMedium"
          style={{
            position: 'absolute',
            left: left + layout.subtitle!.offset[0],
            top: layout.subtitle!.offset[1],
            width: layout.textWidth,
            color: palette.textSecondary,
          }}
          onTextLayout={e => {
            if (!measured?.subtitle?.baseline)
              record('subtitle', e.nativeEvent.lines);
          }}
        >
          {subtitle}
        </FlutterText>
        <View
          testID="rule-option-trailing"
          style={{
            position: 'absolute',
            left: left + layout.trailing!.offset[0],
            top: layout.trailing!.offset[1],
          }}
        >
          <AppIcon name="arrowRight" size={20} color={palette.textSecondary} />
        </View>
      </Pressable>
    </View>
  );
}
