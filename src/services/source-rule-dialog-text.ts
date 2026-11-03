import { FLUTTER_FONT_FAMILY, getFlutterFont } from '@/services/flutter-font';
/** Explicit paragraph-metric seam for dialog intrinsic width and wrapped actions. */
export function measureRuleDialogText(
  text: string,
  width: number,
  fontSize: number,
  lineHeight: number,
  letterSpacing: number,
  weight: number,
) {
  const provider = getFlutterFont();
  if (!provider || width <= 0) return undefined;
  const { Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const builder = Skia.ParagraphBuilder.Make(
    {
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize,
        fontStyle: { weight },
        heightMultiplier: lineHeight / fontSize,
        halfLeading: true,
        letterSpacing,
      },
    },
    provider,
  );
  const paragraph = builder.addText(text || ' ').build();
  paragraph.layout(width);
  const result = {
    width: Math.max(
      paragraph.getMaxIntrinsicWidth(),
      paragraph.getLongestLine(),
    ),
    height: paragraph.getHeight(),
  };
  paragraph.dispose?.();
  builder.dispose?.();
  return result;
}
