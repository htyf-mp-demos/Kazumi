import { SOURCE_SPLIT_ROW_OUTER } from '@/utils/source-split-row';
import { useSourceSplitRow } from '@/hooks/useSourceSplitRow';
import { useMemo, useRef, useState } from 'react';
import {
  I18nManager,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Motion from 'react-native-reanimated';
import { AppIcon, type AppIconName } from './AppIcon';
import { FlutterText } from './FlutterText';
import { useSourceInkRipple } from './SourceInkRipple';
import { useSourceTileHighlight } from './SourceRuleOption';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import { sourceListTileLayout } from '@/utils/source-list-tile';
import { useThemeColors } from '@/theme/colors';
/** Source Syncplay ListTile: explicit content padding overrides SplitListRow's
 * vertical padding; paragraph metrics feed the existing RenderListTile seam. */
export function SourceSyncplayTile({
  title,
  subtitle,
  icon,
  trailing,
  selected = false,
  padding = 18,
  split,
  onPress,
}: {
  title: string;
  subtitle?: string;
  icon?: AppIconName;
  trailing?: AppIconName;
  selected?: boolean;
  padding?: number;
  split?: { first: boolean; last: boolean };
  onPress: () => void;
}) {
  const p = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSourceSystemFont(),
    dark = useKeyboardAppearance() === 'dark',
    ink = useSourceInkRipple();
  const [width, setWidth] = useState(0),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const { surface } = useSourceSplitRow({
    topRadius: split?.first ? SOURCE_SPLIT_ROW_OUTER : 4,
    bottomRadius: split?.last ? SOURCE_SPLIT_ROW_OUTER : 4,
    pressed: Boolean(split && down),
    hovered: Boolean(split && hover),
    focused: Boolean(split && focus),
  });
  const size = useRef<[number, number]>([0, 0]),
    inner = Math.max(0, width - padding * 2),
    textWidth = Math.max(0, inner - (icon ? 40 : 0) - (trailing ? 40 : 0)),
    key = `${title}:${subtitle}:${textWidth}:${fontScale}:${system}:${selected}`;
  type Metric = { height: number; baseline?: number };
  const [native, setNative] = useState<{
    key: string;
    title?: Metric;
    subtitle?: Metric;
  }>({ key: '' });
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
              undefined,
              selected ? 700 : 400,
            ),
            subtitle:
              subtitle === undefined
                ? undefined
                : measureRuleFieldText(
                    subtitle,
                    textWidth,
                    14 * fontScale,
                    1.43,
                    0.25 * fontScale,
                    1,
                  ),
          },
    [system, title, subtitle, textWidth, fontScale, selected],
  );
  const local = native.key === key ? native : undefined,
    titleMetric = measured?.title ?? local?.title ?? { height: 24 * fontScale },
    subMetric =
      subtitle === undefined
        ? undefined
        : (measured?.subtitle ??
          local?.subtitle ?? { height: 20.02 * fontScale });
  const layout = sourceListTileLayout({
    width: inner,
    direction: I18nManager.isRTL ? 'rtl' : 'ltr',
    leading: Boolean(icon),
    trailing: Boolean(trailing),
    leadingSize: 24,
    trailingSize: 24,
    minVerticalPadding: 8,
    titleHeight: titleMetric.height,
    titleBaseline: titleMetric.baseline,
    subtitleHeight: subMetric?.height,
    subtitleBaseline: subMetric?.baseline,
  });
  const pressed = useSourceTileHighlight(
      down,
      dark ? 64 : 102,
      200,
      dark ? '#cccccc' : '#bcbcbc',
    ),
    hovered = useSourceTileHighlight(
      hover,
      10,
      50,
      dark ? '#ffffff' : '#000000',
    ),
    focused = useSourceTileHighlight(
      focus,
      31,
      50,
      dark ? '#ffffff' : '#000000',
    );
  const record = (
    which: 'title' | 'subtitle',
    lines: { height: number; y: number; ascender: number }[],
  ) => {
    if (!lines.length) return;
    const metric = {
      height: Math.max(...lines.map(l => l.height + l.y)),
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
  const tile = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={event => {
        setDown(true);
        ink.begin(
          [
            event.nativeEvent.locationX ?? size.current[0] / 2,
            event.nativeEvent.locationY ?? size.current[1] / 2,
          ],
          size.current,
          dark ? '#cccccc' : '#c8c8c8',
          dark ? 64 : 102,
        );
      }}
      onPressOut={() => {
        setDown(false);
        ink.confirm();
      }}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onLayout={event => {
        const b = event.nativeEvent.layout;
        setWidth(b.width);
        size.current = [b.width, b.height];
        ink.resize(size.current);
      }}
      style={{ height: layout.size[1] }}
    >
      {icon && layout.leading ? (
        <View
          style={{
            position: 'absolute',
            left: padding + layout.leading.offset[0],
            top: layout.leading.offset[1],
          }}
        >
          <AppIcon
            name={icon}
            size={24}
            color={selected ? p.primary : p.textSecondary}
          />
        </View>
      ) : null}
      <FlutterText
        variant="bodyLarge"
        onTextLayout={event => record('title', event.nativeEvent.lines)}
        style={{
          position: 'absolute',
          left: padding + layout.title.offset[0],
          top: layout.title.offset[1],
          width: layout.textWidth,
          color: selected ? p.primary : p.text,
          fontWeight: selected ? '700' : '400',
        }}
      >
        {title}
      </FlutterText>
      {subtitle !== undefined && layout.subtitle ? (
        <FlutterText
          variant="bodyMedium"
          numberOfLines={1}
          onTextLayout={event => record('subtitle', event.nativeEvent.lines)}
          style={{
            position: 'absolute',
            left: padding + layout.subtitle.offset[0],
            top: layout.subtitle.offset[1],
            width: layout.textWidth,
            color: p.textSecondary,
          }}
        >
          {subtitle}
        </FlutterText>
      ) : null}
      {trailing && layout.trailing ? (
        <View
          style={{
            position: 'absolute',
            left: padding + layout.trailing.offset[0],
            top: layout.trailing.offset[1],
          }}
        >
          <AppIcon
            name={trailing}
            size={24}
            color={selected ? p.primary : p.textSecondary}
          />
        </View>
      ) : null}
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, pressed]}
      />
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, hovered]}
      />
      <Motion.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, focused]}
      />
      {ink.layer}
    </Pressable>
  );
  return split ? (
    <Motion.View style={[{ overflow: 'hidden' }, surface]}>{tile}</Motion.View>
  ) : (
    tile
  );
}
