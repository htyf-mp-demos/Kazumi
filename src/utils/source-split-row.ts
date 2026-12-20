export const SOURCE_SPLIT_ROW_GAP = 2;
export const SOURCE_SPLIT_ROW_OUTER = 16;
export const SOURCE_SPLIT_ROW_SPATIAL = {
  mass: 1,
  stiffness: 800,
  damping: 2 * 0.6 * Math.sqrt(800),
};
export const SOURCE_SPLIT_ROW_EFFECTS = {
  mass: 1,
  stiffness: 1600,
  damping: 80,
};

/** The source row gives selection and keyboard focus the same radius as a press. */
export function sourceSplitRowRadius({
  selected,
  enabled,
  pressed,
  focused,
  hovered,
}: {
  selected: boolean;
  enabled: boolean;
  pressed: boolean;
  focused: boolean;
  hovered: boolean;
}) {
  if (selected || (enabled && (pressed || focused)))
    return SOURCE_SPLIT_ROW_OUTER;
  return enabled && hovered ? 12 : undefined;
}
