import { FLUTTER_FONT_FAMILY, getFlutterFont } from '@/services/flutter-font';

/** Paragraph metrics supplied to the original layout seam. This does not make
 * UIKit/Android editable text use SkParagraph's glyphs or selection behavior. */
export function measureRuleFieldText(
  text: string,
  width: number,
  fontSize: number,
  height: number,
  letterSpacing: number,
  maxLines?: number,
  fontWeight = 400,
) {
  const provider = getFlutterFont();
  if (!provider || width <= 0) return undefined;
  const { Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const builder = Skia.ParagraphBuilder.Make(
    {
      maxLines,
      ellipsis: maxLines ? '…' : undefined,
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize,
        fontStyle: { weight: fontWeight },
        heightMultiplier: height,
        halfLeading: true,
        letterSpacing,
      },
    },
    provider,
  );
  const paragraph = builder.addText(text || ' ').build();
  paragraph.layout(width);
  const line = paragraph.getLineMetrics?.()?.[0];
  const result = {
    height: paragraph.getHeight(),
    baseline: line?.baseline,
    width: Math.max(
      paragraph.getMaxIntrinsicWidth(),
      paragraph.getLongestLine(),
    ),
  };
  paragraph.dispose?.();
  builder.dispose?.();
  return result;
}
