import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable } from 'react-native';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

/** Material Expressive action with stadium rest shape and source 48 pt dimensions. */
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
  const [height, setHeight] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion(),
    pressed = useRef(new Animated.Value(0)).current;
  const target = useRef(0);
  useEffect(() => () => pressed.stopAnimation(), [pressed]);
  useLayoutEffect(() => {
    if (disabled) {
      target.current = 0;
      setHovered(false);
      setFocused(false);
    }
    if (!disabled && !reduced) return;
    pressed.stopAnimation();
    pressed.setValue(target.current);
  }, [disabled, pressed, reduced]);
  const animate = (value: number) => {
    if (disabled || target.current === value) return;
    target.current = value;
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
      onLayout={event => setHeight(event.nativeEvent.layout.height)}
      style={{
        borderRadius: pressed.interpolate({
          inputRange: [0, 1],
          outputRange: [Math.max(48, height) / 2, 8],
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
        onTouchCancel={() => animate(0)}
        onPointerCancel={() => animate(0)}
        onHoverIn={disabled ? undefined : () => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={disabled ? undefined : () => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          animate(0);
        }}
        style={({ pressed: down }) => ({
          minWidth: 64,
          minHeight: 48,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: disabled
            ? 'transparent'
            : down || focused
              ? foreground + '1a'
              : hovered
                ? foreground + '14'
                : 'transparent',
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
