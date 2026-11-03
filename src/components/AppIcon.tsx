import Svg, { Path } from 'react-native-svg';
import { Platform } from 'react-native';
import { colors, useThemeColors } from '@/theme/colors';
import { materialIconPaths } from '@/content/material-icons';
import type { SharedValue } from 'react-native-reanimated';
import type { SourceRgba } from '@/utils/source-implicit-decoration';
export type AppIconName = keyof typeof materialIconPaths;
export const settingsBackIcon: AppIconName =
  Platform.OS === 'ios' ? 'backIos' : 'back';
/** 原版 MaterialIcons 字形转为 SVG，避免宿主的同名字体覆盖字码。 */
export function AppIcon({
  name,
  size = 22,
  color = colors.textSecondary,
  animatedColor,
}: {
  name: AppIconName;
  size?: number;
  color?: string;
  animatedColor?: SharedValue<SourceRgba>;
}) {
  useThemeColors();
  if (animatedColor) {
    const { SourceAnimatedIcon } =
      require('./SourceAnimatedIcon') as typeof import('./SourceAnimatedIcon');
    return <SourceAnimatedIcon name={name} size={size} color={animatedColor} />;
  }
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path d={materialIconPaths[name]} fill={color} />
    </Svg>
  );
}
