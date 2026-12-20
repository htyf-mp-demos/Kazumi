import type { MenuAnchor } from '@/components/RuleCard';
export type MenuBounds = { left: number; top: number; right: number; bottom: number };

/** Intersect the host panel, screen safe area, and any caller's local viewport. */
export function materialMenuBounds(
  origin: MenuAnchor,
  screen: { width: number; height: number },
  insets: MenuBounds,
  padding: number,
  viewport?: MenuBounds,
): MenuBounds {
  return {
    left: Math.max(origin.x, insets.left, viewport?.left ?? -Infinity) - origin.x + padding,
    top: Math.max(origin.y, insets.top, viewport?.top ?? -Infinity) - origin.y + padding,
    right: Math.min(
      origin.x + origin.width,
      screen.width - insets.right,
      viewport?.right ?? Infinity,
    ) - origin.x - padding,
    bottom: Math.min(
      origin.y + origin.height,
      screen.height - insets.bottom,
      viewport?.bottom ?? Infinity,
    ) - origin.y - padding,
  };
}

/** A submenu aligns its first row with the triggering row (8pt panel padding). */
export function materialSubmenuPosition(
  anchor: MenuAnchor,
  width: number,
  height: number,
  bounds: MenuBounds,
  rtl = false,
) {
  const axis = bounds.left + bounds.right;
  const anchorLeft = rtl ? axis - anchor.x - anchor.width : anchor.x;
  let left = anchorLeft + anchor.width;
  if (width >= bounds.right - bounds.left) left = bounds.left;
  else if (left + width > bounds.right) {
    const opposite = anchorLeft - width;
    left = opposite >= bounds.left ? opposite : bounds.right - width;
  }
  let top = anchor.y - 8;
  if (height >= bounds.bottom - bounds.top) top = bounds.top;
  else if (top < bounds.top) {
    const below = anchor.y + anchor.height;
    top = below + height <= bounds.bottom ? below : bounds.top;
  } else if (top + height > bounds.bottom) {
    const above = anchor.y - height;
    top = above >= bounds.top ? above : bounds.bottom - height;
  }
  left = Math.max(bounds.left, left);
  return { left: rtl ? axis - left - width : left, top, growsUp: false };
}
/** Top-level Flutter MenuAnchor uses its horizontal-parent bottomStart style. */
export function materialMenuPosition(
  anchor: MenuAnchor,
  menuWidth: number,
  menuHeight: number,
  bounds: MenuBounds,
  rtl = false,
) {
  const left = Math.max(
    bounds.left,
    Math.min(
      rtl ? anchor.x + anchor.width - menuWidth : anchor.x,
      bounds.right - menuWidth,
    ),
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

/** Limit the scroll viewport only when the rendered menu would hit the capsule. */
export function materialMenuBoundsAroundCapsule(
  bounds: MenuBounds,
  capsule: MenuBounds,
  position: { left: number; top: number },
  width: number,
  height: number,
): MenuBounds {
  const { left, top, right, bottom } = capsule;
  const gap = 8;
  if (
    ![left, top, right, bottom].every(Number.isFinite) ||
    right <= left || bottom <= top ||
    right <= bounds.left || left >= bounds.right ||
    position.left >= right + gap || position.left + width <= left - gap ||
    position.top >= bottom + gap || position.top + height <= top - gap
  ) return bounds;
  const below = Math.max(bounds.top, bottom + gap);
  const above = Math.min(bounds.bottom, top - gap);
  if (bounds.bottom - below >= height || bounds.bottom - below >= above - bounds.top)
    return { ...bounds, top: Math.min(below, bounds.bottom) };
  return { ...bounds, bottom: Math.max(bounds.top, above) };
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
