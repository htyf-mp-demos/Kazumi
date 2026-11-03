import { useMemo } from 'react';
import {
  StyleSheet,
  View,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { materialText, type MaterialTextRole } from '@/theme/material-text';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { useSettingsStore } from '@/stores/settings-store';

/** Fractional source advance surrounds an integer-width Skia drawing surface. */
export function FlutterLabel({
  children,
  variant,
  style,
  ...props
}: Omit<TextProps, 'children'> & {
  children: string | number;
  variant?: MaterialTextRole;
}) {
  const { fontScale } = useWindowDimensions();
  const system = useSettingsStore(state => state.settings.useSystemFont);
  const flat: TextStyle =
    StyleSheet.flatten([variant ? materialText[variant] : undefined, style]) ??
    {};
  const scale =
    props.allowFontScaling === false
      ? 1
      : Math.min(
          fontScale,
          props.maxFontSizeMultiplier && props.maxFontSizeMultiplier >= 1
            ? props.maxFontSizeMultiplier
            : Infinity,
        );
  const size = (flat.fontSize ?? 14) * scale;
  const weight =
    flat.fontWeight === 'bold' ? 700 : Number(flat.fontWeight) || 400;
  const spacing = (flat.letterSpacing ?? 0) * scale,
    tabular = flat.fontVariant?.includes('tabular-nums') ?? false;
  const width = useMemo(
    () =>
      system
        ? undefined
        : measureFlutterTextWidth(
            String(children),
            size,
            weight,
            spacing,
            tabular,
          ),
    [children, system, size, weight, spacing, tabular],
  );
  const {
    margin,
    marginHorizontal,
    marginVertical,
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    ...textStyle
  } = flat;
  return (
    <View
      style={{
        width,
        margin,
        marginHorizontal,
        marginVertical,
        marginTop,
        marginRight,
        marginBottom,
        marginLeft,
      }}
    >
      <FlutterText {...props} variant={variant} intrinsic style={textStyle}>
        {children}
      </FlutterText>
    </View>
  );
}
