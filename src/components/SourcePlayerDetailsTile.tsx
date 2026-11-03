import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Motion from 'react-native-reanimated';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { useSourceInkRipple } from './SourceInkRipple';
import { useSourceTileHighlight } from './SourceRuleOption';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import { sourceListTileLayout } from '@/utils/source-list-tile';
import { useThemeColors } from '@/theme/colors';

/** Source's plain ListTile inside SplitListRow (not a SettingsTile). Explicit
 * paragraphs drive the existing RenderListTile seam, including tall subtitles. */
export function SourcePlayerDetailsTile({
  label,
  value,
  compact,
  copy,
  onPress,
  trailing,
  expanded,
}: {
  label: string;
  value?: string;
  compact?: boolean;
  copy?: (text: string) => void;
  onPress?: () => void;
  trailing?: ReactNode;
  expanded?: boolean;
}) {
  const palette = useThemeColors(),
    system = useSourceSystemFont(),
    dark = useKeyboardAppearance() === 'dark',
    { fontScale } = useWindowDimensions();
  const hasSubtitle = value !== undefined,
    text = value || '尚未获取',
    canCopy = value !== undefined && value !== '' && Boolean(copy),
    action = onPress ?? (canCopy ? () => copy!(value!) : undefined);
  const [width, setWidth] = useState(0),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const ink = useSourceInkRipple(),
    size = useRef<[number, number]>([0, 0]);
  const hasTrailing = canCopy || trailing !== undefined,
    inner = Math.max(0, width - 32),
    textWidth = Math.max(0, inner - (hasTrailing ? 64 : 0));
  type Metric = { height: number; baseline?: number };
  const key = `${label}:${text}:${textWidth}:${fontScale}:${compact}:${system}`,
    [native, setNative] = useState<{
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
              label,
              textWidth,
              16 * fontScale,
              1.5,
              0.5 * fontScale,
            ),
            subtitle: hasSubtitle
              ? measureRuleFieldText(
                  text,
                  textWidth,
                  14 * fontScale,
                  1.43,
                  0.25 * fontScale,
                  compact ? 2 : undefined,
                )
              : undefined,
          },
    [system, label, textWidth, text, fontScale, hasSubtitle, compact],
  );
  const local = native.key === key ? native : undefined,
    title = measured?.title ?? local?.title ?? { height: 24 * fontScale },
    subtitle = hasSubtitle
      ? (measured?.subtitle ?? local?.subtitle ?? { height: 20.02 * fontScale })
      : undefined;
  const layout = sourceListTileLayout({
    width: inner,
    leading: false,
    trailing: hasTrailing,
    trailingSize: 48,
    minVerticalPadding: 8,
    titleHeight: title.height,
    titleBaseline: title.baseline,
    subtitleHeight: subtitle?.height,
    subtitleBaseline: subtitle?.baseline,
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
      height: Math.max(...lines.map(line => line.y + line.height)),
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
  return (
    <Pressable
      accessibilityRole={action ? 'button' : 'text'}
      accessibilityLabel={label}
      accessibilityHint={hasSubtitle ? text : undefined}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={action}
      onPressIn={
        action
          ? event => {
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
            }
          : undefined
      }
      onPressOut={
        action
          ? () => {
              setDown(false);
              ink.confirm();
            }
          : undefined
      }
      onHoverIn={() => setHover(Boolean(action))}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(Boolean(action))}
      onBlur={() => setFocus(false)}
      onLayout={event => {
        const b = event.nativeEvent.layout;
        setWidth(b.width);
        size.current = [b.width, b.height];
        ink.resize(size.current);
      }}
      style={{
        height: layout.size[1] + 8,
        paddingHorizontal: 16,
        paddingVertical: 4,
      }}
    >
      <FlutterText
        variant="bodyLarge"
        onTextLayout={event => record('title', event.nativeEvent.lines)}
        style={{
          position: 'absolute',
          left: 16 + layout.title.offset[0],
          top: 4 + layout.title.offset[1],
          width: layout.textWidth,
          color: palette.text,
        }}
      >
        {label}
      </FlutterText>
      {hasSubtitle && layout.subtitle ? (
        <FlutterText
          variant="bodyMedium"
          numberOfLines={compact ? 2 : undefined}
          onTextLayout={event => record('subtitle', event.nativeEvent.lines)}
          style={{
            position: 'absolute',
            left: 16 + layout.subtitle.offset[0],
            top: 4 + layout.subtitle.offset[1],
            width: layout.textWidth,
            color: palette.textSecondary,
          }}
        >
          {text}
        </FlutterText>
      ) : null}
      {layout.trailing ? (
        <View
          style={{
            position: 'absolute',
            right: 16,
            top: 4 + layout.trailing.offset[1],
            width: 48,
            height: 48,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {canCopy ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`复制${label}`}
              onPress={event => {
                event?.stopPropagation();
                copy!(value!);
              }}
              style={{
                width: 48,
                height: 48,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon
                name="copyRounded"
                size={18}
                color={palette.textSecondary}
              />
            </Pressable>
          ) : (
            trailing
          )}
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
}
