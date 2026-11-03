/** Flutter NavigationToolbar middle layout in logical points, including its
 * asymmetric collision clamp and RTL mirroring. Dimensions are finite/nonnegative.
 * Authoritative source is fingerprinted in
 * .htyf-migration/evidence/flutter-reference/sdk-source-fingerprints.json.
 */
export function layoutNavigationToolbarMiddle({
  width,
  leading,
  trailing,
  middle,
  spacing = 16,
  centered = true,
  rtl = false,
}: {
  width: number;
  leading: number;
  trailing: number;
  middle: number;
  spacing?: number;
  centered?: boolean;
  rtl?: boolean;
}) {
  const measured = Math.min(
    Math.max(0, middle),
    Math.max(0, width - leading - trailing - spacing * 2),
  );
  const minimum = leading + spacing;
  let start = minimum;
  if (centered) {
    start = (width - measured) / 2;
    if (start + measured > width - trailing)
      start = width - trailing - measured - spacing;
    else if (start < minimum) start = minimum;
  }
  return { left: rtl ? width - measured - start : start, width: measured };
}
