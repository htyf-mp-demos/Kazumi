export type PhotoSize = { width: number; height: number };
export type PhotoFrame = { scale: number; x: number; y: number };
export type PhotoScaleState = 'initial' | 'covering' | 'original' | 'zoomed';
export type OpenImageGallery = (
  imageUrls: string[],
  initialIndex: number,
) => void;

/** PhotoView's AnimationController.fling(.4), Flutter critical spring (1, 500, 1).
 * AnimationController uses a 1.01 target and a .01 distance tolerance, then clamps
 * progress to [0,1]. Positions and image scale share these dimensionless units.
 */
export function photoFling(reduced = false) {
  const omega = Math.sqrt(500),
    velocity = reduced ? 80 : 0.4,
    progress = (seconds: number) =>
      Math.max(
        0,
        Math.min(
          1,
          1.01 +
            (-1.01 + (velocity - omega * 1.01) * seconds) *
              Math.exp(-omega * seconds),
        ),
      );
  let lower = 0,
    upper = 1;
  for (let i = 0; i < 40; i++) {
    const middle = (lower + upper) / 2;
    if (progress(middle) < 1) lower = middle;
    else upper = middle;
  }
  return {
    duration: upper * 1000,
    easing: (fraction: number) =>
      fraction >= 1 ? 1 : progress(Math.max(0, fraction) * upper),
  };
}

/** Source HitCornersDetector: a gallery owns outward drags at an image edge. */
export function photoCanPanHorizontally(
  frame: PhotoFrame,
  fingerDelta: number,
  view: PhotoSize,
  image: PhotoSize,
) {
  const extent = (image.width * frame.scale - view.width) / 2;
  if (extent <= 0 || fingerDelta === 0) return false;
  return fingerDelta > 0 ? frame.x < extent : frame.x > -extent;
}
export function photoBounds(view: PhotoSize, image: PhotoSize) {
  const contained = Math.min(
      view.width / image.width,
      view.height / image.height,
    ),
    covered = Math.max(view.width / image.width, view.height / image.height);
  return { min: contained, max: covered * 3, contained, covered };
}
/** PhotoView 0.15.0 center-aligned controller.clampPosition. */
export function clampPhotoPosition(
  frame: PhotoFrame,
  view: PhotoSize,
  image: PhotoSize,
): PhotoFrame {
  const dx = Math.max(0, image.width * frame.scale - view.width) / 2,
    dy = Math.max(0, image.height * frame.scale - view.height) / 2;
  return {
    scale: frame.scale,
    x: Math.max(-dx, Math.min(dx, frame.x)) || 0,
    y: Math.max(-dy, Math.min(dy, frame.y)) || 0,
  };
}
/** Same raw-image scale units and gesture delta*ratio as PhotoViewCore. */
export function updatePhotoGesture(
  start: PhotoFrame,
  ratio: number,
  delta: { x: number; y: number },
  view: PhotoSize,
  image: PhotoSize,
) {
  return clampPhotoPosition(
    {
      scale: start.scale * ratio,
      x: (start.x + delta.x) * ratio,
      y: (start.y + delta.y) * ratio,
    },
    view,
    image,
  );
}
/** Default initial→covering→original cycle skips identical clamped scales. */
export function nextPhotoScale(
  state: PhotoScaleState,
  view: PhotoSize,
  image: PhotoSize,
) {
  const bounds = photoBounds(view, image);
  const value = (state: PhotoScaleState) =>
    Math.min(
      bounds.max,
      Math.max(
        bounds.min,
        state === 'covering'
          ? bounds.covered
          : state === 'original'
            ? 1
            : bounds.contained,
      ),
    );
  if (state === 'zoomed')
    return { state: 'initial' as const, scale: value('initial') };
  const cycle = {
    initial: 'covering',
    covering: 'original',
    original: 'initial',
  } as const;
  let next = state,
    previousScale = value(state);
  for (let i = 0; i < 3; i++) {
    next = cycle[next];
    const scale = value(next);
    if (scale !== previousScale || next === state)
      return { state: next, scale };
    previousScale = scale;
  }
  return { state, scale: value(state) };
}
