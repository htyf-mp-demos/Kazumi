import { forwardRef } from 'react';
import { Text as NativeText, type TextProps } from 'react-native';
import Motion, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSettingsStore } from '@/stores/settings-store';
import {
  sourceRgbaHex,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';
import type {
  SkParagraphStyle,
  SkTypefaceFontProvider,
} from '@shopify/react-native-skia';
import { sourceColoredParagraph } from '@/utils/source-colored-paragraph';
/** Shape with the current Source-encoded color on the UI thread, retaining
 * resolved layout. White-mask recoloring failed141 raster comparisons.
 * Source rounds its text color toARGB32; the helper preserves those bytes
 * through native Skia's truncating float bridge. Native font transfer, JSI,
 * frame performance and actual phone glyphs remain unaccepted. */
export function SourceAnimatedParagraph({
  color,
  font,
  text,
  style,
  width,
}: {
  color: SharedValue<SourceRgba>;
  font: SkTypefaceFontProvider;
  text: string;
  style: SkParagraphStyle;
  width: number;
}) {
  const { Skia, Paragraph } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const factory = Skia.ParagraphBuilder;
  const paragraph = useDerivedValue(() =>
    sourceColoredParagraph(factory, font, text, style, width, color.value),
  );
  return <Paragraph paragraph={paragraph} x={0} y={0} width={width} />;
}
/** Same AppText/system-font fallback with UI-thread color animation. Its8bit
 * rounding also matches Source dart:ui text color encoding. */
export const SourceAnimatedNativeText = forwardRef<
  NativeText,
  TextProps & {
    animatedColor: SharedValue<SourceRgba>;
    sourceSystemFont?: boolean;
  }
>(function SourceAnimatedNativeText(
  { animatedColor, sourceSystemFont, ...props },
  ref,
) {
  const setting = useSettingsStore(
      s => sourceSystemFont ?? s.settings.useSystemFont,
    ),
    system = sourceSystemFont ?? setting,
    style = useAnimatedStyle(() => ({
      color: sourceRgbaHex(animatedColor.value),
    }));
  return (
    <Motion.Text
      {...props}
      ref={ref}
      style={[
        system ? undefined : { fontFamily: 'MI_Sans_Regular' },
        props.style,
        style,
      ]}
    />
  );
});
