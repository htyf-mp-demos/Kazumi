import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable } from 'react-native';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

/** Source StateActionButton: 24/12 padding, 20pt icon, 48pt minimum and 28→16 corners. */
export function SourceStateAction({
  label,
  icon,
  onPress,
  tonal = false,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  icon?: AppIconName;
  onPress: () => void;
  tonal?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  useThemeColors();
  const reduced = useReducedMotion(),
    pressed = useRef(new Animated.Value(0)).current;
  useEffect(() => () => pressed.stopAnimation(), [pressed]);
  const animate = (value: number) => {
    pressed.stopAnimation();
    if (reduced) pressed.setValue(value);
    else
      Animated.timing(pressed, {
        toValue: value,
        duration: 200,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: false,
      }).start();
  };
  const foreground = disabled
    ? colors.text + '61'
    : tonal
      ? colors.onSecondaryContainer
      : colors.onPrimary;
  return (
    <Animated.View
      style={{
        borderRadius: pressed.interpolate({
          inputRange: [0, 1],
          outputRange: [28, 16],
        }),
        overflow: 'hidden',
        backgroundColor: disabled
          ? colors.text + '1f'
          : tonal
            ? colors.secondaryContainer
            : colors.primary,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => animate(1)}
        onPressOut={() => animate(0)}
        style={({ pressed: down }) => ({
          minWidth: 64,
          minHeight: 48,
          paddingHorizontal: 24,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor:
            down && !disabled ? foreground + '1a' : 'transparent',
        })}
      >
        {icon ? <AppIcon name={icon} size={20} color={foreground} /> : null}
        <FlutterLabel
          variant="labelLarge"
          style={{ color: foreground, textAlign: 'center' }}
        >
          {label}
        </FlutterLabel>
      </Pressable>
    </Animated.View>
  );
}
