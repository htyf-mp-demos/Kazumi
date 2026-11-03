import type { MenuAnchor } from '@/components/RuleCard';
/** A submenu aligns its first row with the triggering row (8pt panel padding). */
export function materialSubmenuPosition(
  anchor: MenuAnchor,
  width: number,
  height: number,
  bounds: { left: number; top: number; right: number; bottom: number },
) {
  const right = anchor.x + anchor.width;
  return {
    left: Math.max(
      bounds.left,
      Math.min(
        right + width <= bounds.right ? right : anchor.x - width,
        bounds.right - width,
      ),
    ),
    top: Math.max(bounds.top, Math.min(anchor.y - 8, bounds.bottom - height)),
    growsUp: false,
  };
}
/** Top-level Flutter MenuAnchor uses its horizontal-parent bottomStart style. */
export function materialMenuPosition(
  anchor: MenuAnchor,
  menuWidth: number,
  menuHeight: number,
  bounds: { left: number; top: number; right: number; bottom: number },
) {
  const left = Math.max(
    bounds.left,
    Math.min(anchor.x, bounds.right - menuWidth),
  );
  let top = anchor.y + anchor.height;
  if (top < bounds.top)
    top =
      anchor.y + anchor.height + menuHeight <= bounds.bottom
        ? anchor.y + anchor.height
        : bounds.top;
  else if (top + menuHeight > bounds.bottom)
    top =
      anchor.y - menuHeight >= bounds.top
        ? anchor.y - menuHeight
        : bounds.bottom - menuHeight;
  return {
    left,
    top: Math.max(bounds.top, top),
    growsUp: top + menuHeight <= anchor.y + anchor.height / 2,
  };
}

/** Flutter CupertinoScrollbar painter retains inherited safe-area padding. */
export function cupertinoMenuScrollbar(
  viewport: number,
  content: number,
  offset: number,
  safeTop: number,
  safeBottom: number,
) {
  const track = Math.max(0, viewport - safeTop - safeBottom - 6);
  const height = Math.min(
    track,
    Math.max(36, (track * viewport) / Math.max(1, content)),
  );
  const fraction = Math.max(
    0,
    Math.min(1, offset / Math.max(1, content - viewport)),
  );
  return { top: 8 + safeTop + 3 + (track - height) * fraction, height };
}
