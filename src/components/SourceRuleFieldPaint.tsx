import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { imageFieldSkiaPath } from '@/components/SourceImageFieldPaint';
import { sourceImageFieldBorder } from '@/utils/source-image-field';

export function SourceRuleFieldPaint({
  width,
  height,
  gapExtent,
  progress,
  stroke,
  borderColor,
  fillColor,
}: {
  width: number;
  height: number;
  gapExtent: SharedValue<number>;
  progress: SharedValue<number>;
  stroke: SharedValue<number>;
  borderColor: SharedValue<Float32Array>;
  fillColor: SharedValue<Float32Array>;
}) {
  const { Canvas, Path, RoundedRect, Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const path = useDerivedValue(() =>
    width <= 0
      ? Skia.Path.Make()
      : imageFieldSkiaPath(
          Skia,
          sourceImageFieldBorder(
            width,
            height,
            16,
            stroke.value,
            24,
            gapExtent.value,
            progress.value,
          ),
        ),
  );
  return (
    <Canvas
      pointerEvents="none"
      accessible={false}
      style={StyleSheet.absoluteFill}
    >
      <RoundedRect
        x={0}
        y={0}
        width={width}
        height={height}
        r={16}
        color={fillColor}
      />
      <Path
        path={path}
        style="stroke"
        strokeWidth={stroke}
        color={borderColor}
      />
    </Canvas>
  );
}
