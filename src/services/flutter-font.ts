import type { SkTypefaceFontProvider } from '@shopify/react-native-skia';

let provider: SkTypefaceFontProvider | undefined;
let pending: Promise<SkTypefaceFontProvider> | undefined;
export const FLUTTER_FONT_FAMILY = 'KazumiMiSans';
export function getFlutterFont() {
  return provider;
}
/** Unwrapped Source label metrics in logical points, including fractional
 * paragraph height. Callers supply already-scaled text style values. */
export function measureFlutterLabelMetrics(
  text: string,
  fontSize: number,
  height: number,
  letterSpacing: number,
) {
  if (!provider) return undefined;
  const { Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const builder = Skia.ParagraphBuilder.Make(
    {
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize,
        fontStyle: { weight: 400 },
        heightMultiplier: height,
        letterSpacing,
      },
    },
    provider,
  );
  const paragraph = builder.addText(text).build();
  paragraph.layout(100000);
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
/** Intrinsic header width for Flutter's centered-title collision rule. */
export function measureFlutterTextWidth(
  text: string,
  fontSize: number,
  weight = 400,
  letterSpacing = 0,
  tabular = false,
) {
  if (!provider) return undefined;
  const { Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const builder = Skia.ParagraphBuilder.Make(
    {
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize,
        fontStyle: { weight },
        letterSpacing,
        fontFeatures: tabular ? [{ name: 'tnum', value: 1 }] : undefined,
      },
    },
    provider,
  );
  const paragraph = builder.addText(text).build();
  paragraph.layout(100000);
  const width = Math.max(
    paragraph.getMaxIntrinsicWidth(),
    paragraph.getLongestLine(),
  );
  paragraph.dispose?.();
  builder.dispose?.();
  return width;
}
/** Unconstrained Source TextPainter height for fixed-height grid text slots. */
export function measureFlutterTextHeight(
  text: string,
  fontSize: number,
  weight: number,
  height: number,
  letterSpacing = 0,
) {
  if (!provider) return undefined;
  const { Skia } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const builder = Skia.ParagraphBuilder.Make(
    {
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize,
        fontStyle: { weight },
        heightMultiplier: height,
        halfLeading: true,
        letterSpacing,
      },
    },
    provider,
  );
  const paragraph = builder.addText(text).build();
  paragraph.layout(100000);
  const result = Math.ceil(paragraph.getHeight());
  paragraph.dispose?.();
  builder.dispose?.();
  return result;
}
/** Use the unmodified source font and SkParagraph's own synthetic weight. */
export function prepareFlutterFont() {
  if (provider) return Promise.resolve(provider);
  if (!pending)
    pending = (async () => {
      const { Skia } =
        require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
      const source = require('../../assets/fonts/MiSans-Regular.ttf');
      const uri = typeof source === 'string' ? source : source.uri;
      // Re.Pack packages this font as an inline URI, without a network request.
      if (
        typeof uri !== 'string' ||
        !uri.startsWith('data:') ||
        !uri.includes(';base64,')
      ) {
        throw new Error('MiSans inline resource is unavailable');
      }
      const data = Skia.Data.fromBase64(uri.slice(uri.indexOf(',') + 1));
      const face = Skia.Typeface.MakeFreeTypeFaceFromData(data);
      data.dispose();
      if (!face) throw new Error('MiSans typeface could not be loaded');
      const next = Skia.TypefaceFontProvider.Make();
      next.registerFont(face, FLUTTER_FONT_FAMILY);
      face.dispose();
      provider = next;
      return next;
    })().catch(error => {
      pending = undefined;
      throw error;
    });
  return pending;
}
