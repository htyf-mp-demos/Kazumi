import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import Motion, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { FlutterText } from './FlutterText';
import { AppIcon, type AppIconName } from './AppIcon';
import { useSourceInkRipple } from './SourceInkRipple';
import { useSourceTileHighlight } from './SourceRuleOption';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import { sourceListTileLayout } from '@/utils/source-list-tile';
import { measureRuleFieldText } from '@/services/source-rule-field-text';

/** SplitListRow's24/4corners and250ms shape,with the existing Source ink owner.
 * Actual native glyph/layout/raster/focus/timing remains separately unaccepted. */
export function DanmakuSourceRow({
  title,
  subtitle,
  first,
  last,
  episode = false,
  width,
  onPress,
  onHeight,
  leading,
  trailing = !episode,
}: {
  leading?: AppIconName;
  trailing?: boolean;
  title: string;
  subtitle?: string;
  first: boolean;
  last: boolean;
  episode?: boolean;
  width: number;
  onPress: () => void;
  onHeight?: (height: number) => void;
}) {
  const palette = useThemeColors(),
    system = useSourceSystemFont(),
    { fontScale } = useWindowDimensions();
  const dark = useKeyboardAppearance() === 'dark',
    reduced = useReducedMotion(),
    ink = useSourceInkRipple();
  const [pressed, setPressed] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const [native, setNative] = useState<{
    key: string;
    title?: { height: number; baseline: number };
    subtitle?: { height: number; baseline: number };
  }>({ key: '' });
  const size = useRef<readonly [number, number]>([
      width,
      episode ? 60 : subtitle ? 80 : 64,
    ]),
    pointer = useRef(false);
  const cancel = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopCancel = () => {
    if (cancel.current !== null) clearTimeout(cancel.current);
    cancel.current = null;
  };
  useEffect(
    () => () => {
      if (cancel.current !== null) clearTimeout(cancel.current);
    },
    [],
  );
  const inner = Math.max(0, width - 32),
    textWidth = Math.max(0, inner - (leading ? 40 : 0) - (trailing ? 40 : 0));
  const key = `${system}:${fontScale}:${textWidth}:${title}:${subtitle}`;
  const measurements = useMemo(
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
              episode ? 1 : 2,
            ),
            subtitle: subtitle
              ? measureRuleFieldText(
                  subtitle,
                  textWidth,
                  14 * fontScale,
                  1.43,
                  0.25 * fontScale,
                )
              : undefined,
          },
    [system, title, subtitle, textWidth, fontScale, episode],
  );
  const local = native.key === key ? native : undefined;
  const titleMetric = measurements?.title ??
    local?.title ?? { height: 24 * fontScale, baseline: 18 * fontScale };
  const subMetric = subtitle
    ? (measurements?.subtitle ??
      local?.subtitle ?? {
        height: 20.02 * fontScale,
        baseline: 15 * fontScale,
      })
    : undefined;
  const layout = sourceListTileLayout({
    width: inner,
    leading: Boolean(leading),
    leadingSize: 24,
    trailing,
    trailingSize: 24,
    minVerticalPadding: 8,
    titleHeight: titleMetric.height,
    titleBaseline: titleMetric.baseline,
    subtitleHeight: subMetric?.height,
    subtitleBaseline: subMetric?.baseline,
  });
  const height = episode ? 60 : layout.size[1] + 8;
  const top = useSharedValue(first ? 24 : 4),
    bottom = useSharedValue(last ? 24 : 4);
  useEffect(() => {
    const config = {
      duration: reduced ? 0 : 250,
      easing: (t: number) => {
        'worklet';
        return cubic(t, 0.645, 0.045, 0.355, 1);
      },
    };
    top.value = withTiming(pressed || first ? 24 : 4, config);
    bottom.value = withTiming(pressed || last ? 24 : 4, config);
    return () => {
      cancelAnimation(top);
      cancelAnimation(bottom);
    };
  }, [top, bottom, pressed, first, last, reduced]);
  const shape = useAnimatedStyle(() => ({
    borderTopLeftRadius: top.value,
    borderTopRightRadius: top.value,
    borderBottomLeftRadius: bottom.value,
    borderBottomRightRadius: bottom.value,
  }));
  const highlight = useSourceTileHighlight(
    pressed,
    dark ? 64 : 102,
    200,
    dark ? '#cccccc' : '#bcbcbc',
  );
  const hovered = useSourceTileHighlight(
    hover,
    10,
    50,
    dark ? '#ffffff' : '#000000',
  );
  const focused = useSourceTileHighlight(
    focus,
    31,
    50,
    dark ? '#ffffff' : '#000000',
  );
  const begin = (event?: GestureResponderEvent) => {
    const x = event?.nativeEvent.locationX,
      y = event?.nativeEvent.locationY;
    ink.begin(
      [
        Number.isFinite(x) ? x! : size.current[0] / 2,
        Number.isFinite(y) ? y! : size.current[1] / 2,
      ],
      size.current,
      dark ? '#cccccc' : '#c8c8c8',
      dark ? 64 : 102,
    );
  };
  const record = (
    which: 'title' | 'subtitle',
    lines: { y: number; height: number; ascender: number }[],
  ) => {
    if (!lines.length) return;
    const value = {
      height: Math.max(...lines.map(line => line.y + line.height)),
      baseline: lines[0].y + lines[0].ascender,
    };
    setNative(old =>
      old.key === key &&
      old[which]?.height === value.height &&
      old[which]?.baseline === value.baseline
        ? old
        : { ...(old.key === key ? old : {}), key, [which]: value },
    );
  };
  return (
    <View style={episode ? { height: 64, paddingVertical: 2 } : undefined}>
      <Motion.View
        style={[
          { overflow: 'hidden', backgroundColor: palette.surface, height },
          shape,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={subtitle}
          onLayout={event => {
            const bounds = event.nativeEvent.layout;
            size.current = [bounds.width, bounds.height];
            ink.resize(size.current);
            onHeight?.(bounds.height);
          }}
          onPressIn={event => {
            stopCancel();
            pointer.current = true;
            setPressed(true);
            begin(event);
          }}
          onPressOut={() => {
            setPressed(false);
            stopCancel();
            cancel.current = setTimeout(() => {
              cancel.current = null;
              pointer.current = false;
              ink.cancel();
            }, 0);
          }}
          onTouchCancel={() => {
            stopCancel();
            pointer.current = false;
            setPressed(false);
            ink.cancel();
          }}
          onHoverIn={() => setHover(true)}
          onHoverOut={() => setHover(false)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onPress={() => {
            stopCancel();
            if (!pointer.current) begin();
            pointer.current = false;
            ink.confirm();
            onPress();
          }}
          style={{ flex: 1 }}
        >
          <Motion.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, hovered]}
          />
          <Motion.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, focused]}
          />
          <Motion.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, highlight]}
          />
          {ink.layer}
          {leading ? (
            <View
              pointerEvents="none"
              style={{ position: 'absolute', left: 16, top: (height - 24) / 2 }}
            >
              <AppIcon name={leading} size={24} color={palette.textSecondary} />
            </View>
          ) : null}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 16 + (leading ? 40 : 0),
              width: layout.textWidth,
              top: episode
                ? (height - titleMetric.height) / 2
                : layout.title.offset[1] + 4,
            }}
          >
            <FlutterText
              variant="bodyLarge"
              sourceSystemFont={system}
              numberOfLines={episode ? 1 : 2}
              onTextLayout={event => record('title', event.nativeEvent.lines)}
              style={{ color: palette.text }}
            >
              {title}
            </FlutterText>
          </View>
          {subtitle && layout.subtitle ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 16 + (leading ? 40 : 0),
                width: layout.textWidth,
                top: layout.subtitle.offset[1] + 4,
              }}
            >
              <FlutterText
                variant="bodyMedium"
                sourceSystemFont={system}
                onTextLayout={event =>
                  record('subtitle', event.nativeEvent.lines)
                }
                style={{ color: palette.textSecondary }}
              >
                {subtitle}
              </FlutterText>
            </View>
          ) : null}
          {trailing ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: 16,
                top: (height - 24) / 2,
              }}
            >
              <AppIcon
                name="chevronRight"
                size={24}
                color={palette.textSecondary}
              />
            </View>
          ) : null}
        </Pressable>
      </Motion.View>
    </View>
  );
}
