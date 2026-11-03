import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { getFlutterFont, FLUTTER_FONT_FAMILY } from '@/services/flutter-font';
import {
  sourceImageFieldBorder,
  type ImageFieldBorderVector,
} from '@/utils/source-image-field';
import type { Skia as SkiaType } from '@shopify/react-native-skia';

/** Public Skia builder retains Source addArc's new-contour semantics. */
export function imageFieldSkiaPath(
  Skia: typeof SkiaType,
  vector: ImageFieldBorderVector,
) {
  'worklet';
  const builder = Skia.PathBuilder.Make();
  if (vector[0] === 'rrect') {
    const [, , left, top, right, bottom, radius] = vector;
    builder.addRRect({
      rect: { x: left, y: top, width: right - left, height: bottom - top },
      rx: radius,
      ry: radius,
    });
  } else {
    for (const command of vector[2]) {
      if (command[0] === 'move') builder.moveTo(command[1], command[2]);
      else if (command[0] === 'line') builder.lineTo(command[1], command[2]);
      else
        builder.addArc(
          {
            x: command[1],
            y: command[2],
            width: command[3],
            height: command[4],
          },
          (command[5] * 180) / Math.PI,
          (command[6] * 180) / Math.PI,
        );
    }
  }
  const path = builder.detach();
  builder.dispose?.();
  return path;
}
export function ImageFieldBorderPaint({
  width,
  height,
  gapExtent,
  progress,
  stroke,
  color,
  radius = 16,
}: {
  width: number;
  height: number;
  gapExtent: SharedValue<number>;
  progress: SharedValue<number>;
  stroke: SharedValue<number>;
  color: SharedValue<Float32Array>;
  radius?: number;
}) {
  const { Canvas, Path, Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const path = useDerivedValue(() =>
    width <= 0
      ? Skia.Path.Make()
      : imageFieldSkiaPath(
          Skia,
          sourceImageFieldBorder(
            width,
            height,
            radius,
            stroke.value,
            16,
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
      <Path path={path} style="stroke" strokeWidth={stroke} color={color} />
    </Canvas>
  );
}
/** Glyphs retain Float32 color interpolation instead of re-parsing CSS integer
 * RGB channels. The native Text sibling owns measurement/accessibility. */
export function ImageFieldLabelPaint({
  text,
  width,
  height,
  fontSize,
  letterSpacing,
  color,
}: {
  text: string;
  width: SharedValue<number>;
  height: number;
  fontSize: number;
  letterSpacing: number;
  color: SharedValue<Float32Array>;
}) {
  const { Canvas, Group, Paint, ColorMatrix, Paragraph, Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const provider = getFlutterFont();
  const paragraph = useMemo(() => {
    if (!provider) return null;
    const builder = Skia.ParagraphBuilder.Make(
      {
        maxLines: 1,
        ellipsis: '…',
        textStyle: {
          fontFamilies: [FLUTTER_FONT_FAMILY],
          fontSize,
          heightMultiplier: 1,
          halfLeading: true,
          letterSpacing,
          color: Skia.Color('#000000'),
        },
      },
      provider,
    );
    const value = builder.addText(text).build();
    builder.dispose?.();
    return value;
  }, [provider, text, fontSize, letterSpacing, Skia]);
  // Host builders can be GC-managed without dispose(). Canvas retains the
  // paragraph on its render thread; let the native JSI lifetime release it
  // after the final draw instead of invalidating it during React cleanup.
  const matrix = useDerivedValue(() => {
    const c = color.value;
    return [
      0,
      0,
      0,
      0,
      c[0],
      0,
      0,
      0,
      0,
      c[1],
      0,
      0,
      0,
      0,
      c[2],
      0,
      0,
      0,
      c[3],
      0,
    ];
  });
  // This host truncates a fractional Paragraph width before laying out text.
  // Keep the Source label/gap geometry fractional, but reserve its final point
  // for paint so e.g. the 82.5pt server label is not ellipsized into 82pt.
  const paintWidth = useDerivedValue(() => Math.ceil(width.value));
  if (!paragraph) return null;
  return (
    <Canvas
      pointerEvents="none"
      accessible={false}
      style={[
        StyleSheet.absoluteFill,
        { height: Math.ceil(height), right: -1 },
      ]}
    >
      <Group
        layer={
          <Paint>
            <ColorMatrix matrix={matrix} />
          </Paint>
        }
      >
        <Paragraph paragraph={paragraph} x={0} y={0} width={paintWidth} />
      </Group>
    </Canvas>
  );
}
