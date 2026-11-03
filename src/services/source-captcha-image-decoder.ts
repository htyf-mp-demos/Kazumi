import { normalizeSourceBase64 } from './source-rule-import';
import type { SourceCaptchaImage } from '@/collector/captcha/source-captcha-image';
/** Source base64Decode + image-codec validation at the available Skia boundary.
 * A URI is published only after decode succeeds; decoded native resources are
 * released immediately. Renderer/codec format/raster parity needs device proof. */
export async function decodeSourceCaptchaImage(
  dataUrl: string,
): Promise<SourceCaptchaImage | null> {
  try {
    // Native codec access belongs to an actual image event; importing a source
    // picker must not initialize a codec or require a mounted rendering surface.
    const { Skia } =
      require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const base64 = normalizeSourceBase64(dataUrl.split(',').at(-1) ?? '');
    const bytes = Skia.Data.fromBase64(base64);
    try {
      const image = Skia.Image.MakeImageFromEncoded(bytes);
      if (!image) return null;
      try {
        return {
          uri: `data:image/png;base64,${base64}`,
          width: image.width(),
          height: image.height(),
        };
      } finally {
        image.dispose();
      }
    } finally {
      bytes.dispose();
    }
  } catch {
    return null;
  }
}
