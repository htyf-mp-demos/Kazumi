import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { materialShapes } from '@/content/material-shapes';
export function StateIconBadge({
  icon,
  size = 80,
  iconSize = 36,
  background,
  foreground,
  shape = 'cookie',
}: {
  icon: AppIconName;
  size?: number;
  iconSize?: number;
  background: string;
  foreground: string;
  shape?: keyof typeof materialShapes;
}) {
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 1 1"
        style={{ position: 'absolute' }}
      >
        <Path d={materialShapes[shape]} fill={background} />
      </Svg>
      <AppIcon name={icon} size={iconSize} color={foreground} />
    </View>
  );
}
