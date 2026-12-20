import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from './AppIcon';
import { FlutterLabel } from './FlutterLabel';
import { useThemeColors } from '@/theme/colors';

/** Source M3 FilterChip: 38pt visual at default scale, 48pt touch target. */
export function MaterialChip({
  label,
  selected,
  onPress,
  disabled = false,
  showCheck = true,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  showCheck?: boolean;
}) {
  const palette = useThemeColors();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useLayoutEffect(() => {
    if (!disabled) return;
    setHovered(false);
    setFocused(false);
  }, [disabled]);
  const { fontScale } = useWindowDimensions();
  const labelPadding = 8 - 4 * Math.max(0, Math.min(1, fontScale - 1));
  const disabledFill = palette.text + '1f';
  const foreground = disabled
    ? palette.text + '61'
    : selected
      ? palette.onSecondaryContainer
      : palette.textSecondary;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      focusable={!disabled}
      onHoverIn={() => {
        if (!disabled) setHovered(true);
      }}
      onHoverOut={() => setHovered(false)}
      onFocus={() => {
        if (!disabled) setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      onPress={disabled ? undefined : onPress}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      {({ pressed }) => {
        const opacity = disabled
          ? ''
          : pressed
            ? '1a'
            : focused
              ? '1f'
              : hovered
                ? '14'
                : '';
        return (
          <View
            style={{
              minHeight: 38,
              padding: 7,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: selected
                ? 'transparent'
                : disabled
                  ? disabledFill
                  : palette.border,
              backgroundColor: selected
                ? disabled
                  ? disabledFill
                  : palette.secondaryContainer
                : 'transparent',
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            {opacity ? (
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderRadius: 8,
                    backgroundColor:
                      (selected ? palette.onSecondaryContainer : palette.text) +
                      opacity,
                  },
                ]}
              />
            ) : null}
            {selected && showCheck ? (
              <AppIcon
                name="check"
                size={Math.max(16, 20.02 * fontScale)}
                color={foreground}
              />
            ) : null}
            <FlutterLabel
              variant="labelLarge"
              style={{ marginHorizontal: labelPadding, color: foreground }}
            >
              {label}
            </FlutterLabel>
          </View>
        );
      }}
    </Pressable>
  );
}
import { useLayoutEffect, useState } from 'react';
