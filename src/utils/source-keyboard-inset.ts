export function isSourceDockedKeyboard(
  frame: { width: number; height: number; screenY: number } | null,
  viewport: { width: number; height: number },
  screenHeight: number,
  requireBottomContact: boolean,
) {
  if (frame === null) return false;
  const bottom = frame.screenY + frame.height;
  return frame.height > 0 &&
    frame.width >= viewport.width - 1 &&
    frame.screenY < screenHeight &&
    (!requireBottomContact ||
      (bottom >= viewport.height - 1 && bottom <= screenHeight + 1));
}
