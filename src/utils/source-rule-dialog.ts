export type DialogSize = [number, number];
export type DialogAlignment =
  | 'start'
  | 'end'
  | 'center'
  | 'spaceBetween'
  | 'spaceAround'
  | 'spaceEvenly'
  | null;
export type SourceOverflowOptions = {
  width: number;
  maxHeight: number;
  children: DialogSize[];
  spacing: number;
  overflowSpacing: number;
  alignment: DialogAlignment;
  overflowAlignment: 'start' | 'end' | 'center';
  direction: 'down' | 'up';
  textDirection: 'ltr' | 'rtl';
};
/** Original RenderOverflowBar behavior. Child sizes/intrinsics are a caller seam. */
export function sourceDialogOverflow(o: SourceOverflowOptions) {
  const count = o.children.length;
  if (!count) return { size: [0, 0], dry: [0, 0], intrinsic: 0, positions: [] };
  const children = o.children.map(
    ([w, h]) => [Math.min(w, o.width), Math.min(h, o.maxHeight)] as DialogSize,
  );
  const sum = children.reduce((n, c) => n + c[0], 0),
    actual = sum + o.spacing * (count - 1),
    rtl = o.textDirection === 'rtl';
  const positions: DialogSize[] = Array.from({ length: count }, () => [0, 0]);
  let size: DialogSize;
  if (actual > o.width) {
    let y = 0;
    for (let k = 0; k < count; k++) {
      const i = o.direction === 'down' ? k : count - 1 - k,
        [w, h] = children[i];
      const x =
        o.overflowAlignment === 'center'
          ? (o.width - w) / 2
          : o.overflowAlignment === 'start'
            ? rtl
              ? o.width - w
              : 0
            : rtl
              ? 0
              : o.width - w;
      positions[i] = [x, y];
      y += h + o.overflowSpacing;
    }
    size = [o.width, Math.min(o.maxHeight, y - o.overflowSpacing)];
  } else {
    const height = Math.max(...children.map(c => c[1]));
    const overall = o.alignment === null ? actual : o.width;
    size = [Math.min(o.width, overall), Math.min(o.maxHeight, height)];
    let x = rtl ? size[0] - children[0][0] : 0,
      spacing = o.spacing;
    switch (o.alignment) {
      case 'center': {
        const half = (size[0] - actual) / 2;
        x = rtl ? size[0] - half - children[0][0] : half;
        break;
      }
      case 'end':
        x = rtl ? actual - children[0][0] : size[0] - actual;
        break;
      case 'spaceBetween':
        spacing = (size[0] - sum) / (count - 1);
        break;
      case 'spaceAround':
        spacing = (size[0] - sum) / count;
        x = rtl ? size[0] - spacing / 2 - children[0][0] : spacing / 2;
        break;
      case 'spaceEvenly':
        spacing = (size[0] - sum) / (count + 1);
        x = rtl ? size[0] - spacing - children[0][0] : spacing;
        break;
    }
    for (let i = 0; i < count; i++) {
      positions[i] = [x, (height - children[i][1]) / 2];
      if (!rtl) x += children[i][0] + spacing;
      else if (i + 1 < count) x -= children[i + 1][0] + spacing;
    }
  }
  return {
    size,
    dry: size,
    intrinsic:
      o.children.reduce((n, c) => n + c[0], 0) + o.spacing * (count - 1),
    positions,
  };
}
export function sourceDialogPaddingScale(scale: number) {
  const t = Math.max(1, Math.min(2, scale)) - 1;
  return 1 * (1 - t) + (1 / 3) * t;
}
export function sourceDialogIntrinsicWidth(
  available: number,
  intrinsic: number,
) {
  return Math.max(0, Math.min(available, intrinsic));
}
export function sourceDialogTapSize(
  width: number,
  height: number,
  maxWidth = Infinity,
  maxHeight = Infinity,
): DialogSize {
  return [
    Math.min(maxWidth, Math.max(width, 48)),
    Math.min(maxHeight, Math.max(height, 48)),
  ];
}
export type DialogInsets = [number, number, number, number];
export function sourceButtonPadding(
  a: DialogInsets,
  b: DialogInsets,
  c: DialogInsets,
  scale: number,
): DialogInsets {
  if (scale <= 1) return a;
  if (scale >= 3) return c;
  const from = scale < 2 ? a : b,
    to = scale < 2 ? b : c,
    t = scale < 2 ? scale - 1 : scale - 2;
  return from.map((n, i) => n * (1 - t) + to[i] * t) as DialogInsets;
}
export function sourceRuleActionPadding(
  kind: 'text' | 'filled',
  icon: boolean,
  scale: number,
) {
  if (kind === 'text')
    return sourceButtonPadding(
      [12, 8, 12, 8],
      [8, 0, 8, 0],
      [4, 0, 4, 0],
      scale,
    );
  return icon
    ? sourceButtonPadding([16, 0, 24, 0], [8, 0, 12, 0], [4, 0, 6, 0], scale)
    : sourceButtonPadding([24, 0, 24, 0], [12, 0, 12, 0], [6, 0, 6, 0], scale);
}
export function sourceRuleActionMetrics({
  kind,
  iconSize = 0,
  labelWidth,
  labelHeight,
  fontScale,
  available = Infinity,
  minWidth = 64,
  minHeight = 40,
  paddingOverride,
}: {
  kind: 'text' | 'filled';
  iconSize?: number;
  labelWidth: number;
  labelHeight: number;
  fontScale: number;
  available?: number;
  minWidth?: number;
  minHeight?: number;
  /** Source explicit ButtonStyle padding in logical points; overrides scaled defaults. */
  paddingOverride?: DialogInsets;
}) {
  const padding =
      paddingOverride ?? sourceRuleActionPadding(kind, iconSize > 0, fontScale),
    gap = iconSize
      ? 8 * (2 - Math.max(1, Math.min(2, fontScale))) +
        4 * (Math.max(1, Math.min(2, fontScale)) - 1)
      : 0;
  const width = Math.min(
    available,
    Math.max(minWidth, labelWidth + iconSize + gap + padding[0] + padding[2]),
  );
  const height = Math.max(
    minHeight,
    Math.max(labelHeight, iconSize) + padding[1] + padding[3],
  );
  const tap = sourceDialogTapSize(width, height, available);
  return {
    width: tap[0],
    height: tap[1],
    bodyWidth: width,
    bodyHeight: height,
    padding,
    gap,
    labelWidth: Math.max(
      0,
      Math.min(labelWidth, width - padding[0] - padding[2] - iconSize - gap),
    ),
    offset: [(tap[0] - width) / 2, (tap[1] - height) / 2],
  };
}
