export type SourceIconButtonStates = {
  disabled?: boolean;
  selected?: boolean;
  pressed?: boolean;
  hovered?: boolean;
  focused?: boolean;
};
export type SourceIconMaterialBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};
/** Source standard M3 IconButton defaults. Material is40pt; mobile padded
 * hit-testing is48pt. The overlay getter deliberately preserves Source's state
 * precedence even for an externally supplied disabled+pressed state set. */
export function sourceStandardIconButtonState(
  states: SourceIconButtonStates,
  palette: { text: string; textSecondary: string; primary: string; onSecondaryContainer?: string },
  foregroundRole: keyof typeof palette = states.selected
    ? 'primary'
    : 'textSecondary',
) {
  const rgb = (palette[foregroundRole] ?? palette.textSecondary).slice(0, 7);
  const alpha = states.pressed
    ? 26
    : states.hovered
      ? 20
      : states.focused
        ? 26
        : 0;
  return {
    foreground: states.disabled ? palette.text.slice(0, 7) + '61' : rgb + 'ff',
    overlay: alpha ? rgb + alpha.toString(16).padStart(2, '0') : '#00000000',
    rgb,
    alpha,
    materialSize: 40,
    tapSize: 48,
    padding: 8,
    iconSize: 24,
    animationMs: 200,
  };
}
/** _RenderInputPadding first tests the actual child rectangle. A tap in the
 * surrounding padding is redirected to its center, rather than clamped to an
 * edge. Bounds are measured so a constrained Material retains its own origin. */
export function sourceIconButtonInkPosition(
  point: readonly [number, number],
  bounds: SourceIconMaterialBounds,
): readonly [number, number] | undefined {
  if (
    ![...point, bounds.x, bounds.y, bounds.width, bounds.height].every(
      Number.isFinite,
    ) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  )
    return;
  const x = point[0] - bounds.x,
    y = point[1] - bounds.y;
  return x >= 0 && y >= 0 && x < bounds.width && y < bounds.height
    ? [x, y]
    : [bounds.width / 2, bounds.height / 2];
}
