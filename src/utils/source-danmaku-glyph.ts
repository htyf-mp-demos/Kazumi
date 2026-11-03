/** Pinned canvas_danmaku image-space geometry. Input metrics/stroke are logical
 * points; raster pixel dimensions round up before inverse-DPR painting. */
export function sourceCanvasGlyphGeometry(
  glyphWidth: number,
  glyphHeight: number,
  stroke: number,
  selfSend: boolean,
  dpr: number,
) {
  const width = glyphWidth + stroke + (selfSend ? 4 : 0),
    height = glyphHeight + stroke,
    widthPixels = Math.ceil(width * dpr),
    heightPixels = Math.ceil(height * dpr);
  return {
    width,
    height,
    widthPixels,
    heightPixels,
    rasterWidth: widthPixels / dpr,
    rasterHeight: heightPixels / dpr,
    textX: stroke / 2 + (selfSend ? 2 : 0),
    textY: stroke / 2,
  };
}
