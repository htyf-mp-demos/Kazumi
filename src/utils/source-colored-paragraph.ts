import type {
  SkParagraphStyle,
  SkTypefaceFontProvider,
  Skia,
} from '@shopify/react-native-skia';
import type { SourceRgba } from './source-implicit-decoration';
/** Source dart:ui TextStyle encodes color.value/toARGB32 before painting:
 * round each finite sRGB channel to8bits. Do this before the native Skia
 * Float32Array→SkColor truncation. Controller colors remain unrounded.
 * All256 byte values survive that pinned native float transport exactly. */
export function sourceParagraphColor(color: SourceRgba): Float32Array {
  'worklet';
  return new Float32Array(
    color.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255) / 255),
  );
}
/** Paint using Source encoded color, preserving color-dependent glyph AA.
 * Width/style are already resolved in logical points. Builder is temporary;
 * retained paragraphs follow Skia draw-thread/GC ownership. Actual host font
 * transfer, JSI, raster and performance remain device acceptance work. */
export function sourceColoredParagraph(
  factory: typeof Skia.ParagraphBuilder,
  font: SkTypefaceFontProvider,
  text: string,
  style: SkParagraphStyle,
  width: number,
  color: SourceRgba,
) {
  'worklet';
  const builder = factory.Make(
    {
      ...style,
      textStyle: { ...style.textStyle, color: sourceParagraphColor(color) },
    },
    font,
  );
  const paragraph = builder.addText(text).build();
  builder.dispose?.();
  paragraph.layout(width);
  return paragraph;
}
