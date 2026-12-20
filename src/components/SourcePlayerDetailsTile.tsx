import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Motion from 'react-native-reanimated';
import { SourceIconButton } from './SourceIconButton';
import { FlutterText } from './FlutterText';
import { useSheetPageFocus } from './SourceSheetPager';
import { AppText } from './AppText';
import { materialText } from '@/theme/material-text';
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
    canCopy = value !== undefined && value !== '' && Boolean(copy);
  const pageFocused = useRef(false);
  useSheetPageFocus(
    useCallback(() => {
      pageFocused.current = true;
      return () => {
        pageFocused.current = false;
      };
    }, []),
  );
  const copyValue = () => {
    if (pageFocused.current && value) copy?.(value);
  };
  const action = onPress
    ? () => {
        if (pageFocused.current) onPress();
      }
    : canCopy
      ? copyValue
      : undefined;
  const [width, setWidth] = useState(0),
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const ink = useSourceInkRipple(),
    size = useRef<[number, number]>([0, 0]);
  const trailingSize = canCopy ? 48 : trailing !== undefined ? 24 : 0,
    inner = Math.max(0, width - 32),
    textWidth = Math.max(0, inner - (trailingSize ? Math.max(trailingSize + 16, 32) : 0));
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
    trailing: trailingSize > 0,
    trailingSize,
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
    const visibleLines = which === 'subtitle' && compact ? lines.slice(0, 2) : lines;
    if (!visibleLines.length) return;
    const metric = {
      height: Math.max(...visibleLines.map(line => line.y + line.height)),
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
  const recordHeight = (which: 'title' | 'subtitle', height: number) => {
    if (height <= 0) return;
    setNative(old => {
      const measurements = old.key === key ? old : { key };
      if (measurements[which]?.baseline !== undefined ||
          measurements[which]?.height === height) return old;
      return { ...measurements, [which]: { height } };
    });
  };
  return (
    <View
      onLayout={event => {
        const b = event.nativeEvent.layout;
        setWidth(b.width);
        size.current = [b.width, b.height];
        ink.resize(size.current);
      }}
      style={{ height: layout.size[1] + 8 }}
    >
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
        style={StyleSheet.absoluteFill}
      >
        <FlutterText
          variant="bodyLarge"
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
      </Pressable>
      {textWidth > 0 && (!measured?.title || (hasSubtitle && !measured?.subtitle)) ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            opacity: 0,
            width: textWidth,
            // Measure native text outside the current (possibly one-line) row height.
            height: Math.max(128, (label.length + (compact ? 2 : text.length)) * 32 * fontScale),
          }}
        >
          {!measured?.title ? (
            <AppText
              sourceSystemFont={system}
              style={materialText.bodyLarge}
              onTextLayout={event => record('title', event.nativeEvent.lines)}
              onLayout={event => recordHeight('title', event.nativeEvent.layout.height)}
            >
              {label}
            </AppText>
          ) : null}
          {hasSubtitle && !measured?.subtitle ? (
            <AppText
              sourceSystemFont={system}
              style={materialText.bodyMedium}
              numberOfLines={compact ? 2 : undefined}
              onTextLayout={event => record('subtitle', event.nativeEvent.lines)}
              onLayout={event => recordHeight('subtitle', event.nativeEvent.layout.height)}
            >
              {text}
            </AppText>
          ) : null}
        </View>
      ) : null}
      {layout.trailing ? (
        <View
          pointerEvents={canCopy ? 'box-none' : 'none'}
          style={{
            position: 'absolute',
            right: 16,
            top: 4 + layout.trailing.offset[1],
            width: layout.trailing.size[0],
            height: layout.trailing.size[1],
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {canCopy ? (
            <SourceIconButton
              label={`复制${label}`}
              icon="copyRounded"
              iconSize={18}
              onPress={copyValue}
            />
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
    </View>
  );
}
