// Copyright 2014 The Flutter Authors. All rights reserved.
// _DropdownRoute.getMenuLimits, fixed48pt item adapter. BSD-3-Clause:
// docs/licenses/flutter.txt; installed dropdown.dart reference100.
export function sourceDropdownLimits(
  top: number,
  buttonHeight: number,
  availableHeight: number,
  count: number,
  selected: number,
) {
  const maxHeight = Math.max(0, availableHeight - 96),
    bottom = Math.min(top + buttonHeight, availableHeight),
    selectedOffset = 8 + selected * 48;
  const topLimit = Math.min(48, top),
    bottomLimit = Math.max(availableHeight - 48, bottom),
    preferred = count * 48 + 16,
    height = Math.min(maxHeight, preferred);
  let menuTop = top - selectedOffset - (48 - buttonHeight) / 2,
    menuBottom = menuTop + height;
  if (menuTop < topLimit) {
    menuTop = Math.min(top, topLimit);
    menuBottom = menuTop + height;
  }
  if (menuBottom > bottomLimit) {
    menuBottom = Math.max(bottom, bottomLimit);
    menuTop = menuBottom - height;
  }
  if (menuBottom - 24 < bottom - buttonHeight / 2) {
    menuBottom = bottom - buttonHeight / 2 + 24;
    menuTop = menuBottom - height;
  }
  const scrollOffset =
    preferred > maxHeight
      ? Math.min(
          Math.max(0, selectedOffset - (top - menuTop)),
          preferred - height,
        )
      : 0;
  return { top: menuTop, height, scrollOffset };
}
