import { Pressable } from 'react-native';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { colors, useThemeColors } from '@/theme/colors';
/** Flutter IconButton：44点触控区和语义标签，无文字边框按钮。 */
export function HeaderAction({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled }}
      android_ripple={{ color: colors.surfaceMuted, borderless: true }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
        opacity: disabled ? 0.38 : 1,
      })}
    >
      <AppIcon name={icon} size={24} color={colors.text} />
    </Pressable>
  );
}
