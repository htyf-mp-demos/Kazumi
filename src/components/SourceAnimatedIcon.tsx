import Svg, { Path } from 'react-native-svg';
import Motion, {
  useAnimatedProps,
  type SharedValue,
} from 'react-native-reanimated';
import { materialIconPaths } from '@/content/material-icons';
import type { AppIconName } from './AppIcon';
import {
  sourceRgbaHex,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';
const AnimatedPath = Motion.createAnimatedComponent(Path);
/** Preserve the original icon outline/viewBox; only its native fill changes.
 * Reanimated4 processes SVG fill colors before the native brush update. */
export function SourceAnimatedIcon({
  name,
  size,
  color,
}: {
  name: AppIconName;
  size: number;
  color: SharedValue<SourceRgba>;
}) {
  const props = useAnimatedProps(() => ({ fill: sourceRgbaHex(color.value) }));
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <AnimatedPath d={materialIconPaths[name]} animatedProps={props} />
    </Svg>
  );
}
