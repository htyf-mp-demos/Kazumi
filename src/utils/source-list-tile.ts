export type ListTileAlignment =
  | 'threeLine'
  | 'titleHeight'
  | 'top'
  | 'center'
  | 'bottom';
export type SourceListTileMetrics = {
  width: number;
  titleHeight: number;
  titleBaseline?: number | null;
  subtitleHeight?: number | null;
  subtitleBaseline?: number | null;
  direction?: 'ltr' | 'rtl';
  alignment?: ListTileAlignment;
  threeLine?: boolean;
  dense?: boolean;
  density?: number;
  leading?: boolean;
  trailing?: boolean;
  /** Caller-specific RenderListTile inputs, before outer contentPadding. */
  leadingSize?: number;
  trailingSize?: number;
  minVerticalPadding?: number;
};
/** Source RenderListTile at explicit child paragraph/baseline metrics. */
export function sourceListTileLayout(m: SourceListTileMetrics) {
  const width = m.width,
    minVertical = m.minVerticalPadding ?? 14,
    density = m.density ?? 0,
    three = m.threeLine ?? false,
    dense = m.dense ?? false,
    rtl = m.direction === 'rtl',
    hasSubtitle = m.subtitleHeight !== null && m.subtitleHeight !== undefined;
  const leading =
    m.leading === false
      ? null
      : [
          Math.min(m.leadingSize ?? 24, width),
          Math.min(m.leadingSize ?? 24, (dense ? 48 : 56) + density * 4),
        ];
  const trailing =
    m.trailing === false
      ? null
      : [
          Math.min(m.trailingSize ?? 20, width),
          Math.min(m.trailingSize ?? 20, (dense ? 48 : 56) + density * 4),
        ];
  const start = leading ? Math.max(24, leading[0]) + 16 : 0,
    end = trailing ? Math.max(trailing[0] + 16, 32) : 0,
    textWidth = Math.max(0, width - start - end);
  const target =
    density * 4 +
    (three
      ? dense
        ? 76
        : 88
      : hasSubtitle
        ? dense
          ? 64
          : 72
        : dense
          ? 48
          : 56);
  let height: number, titleY: number, subtitleY: number | undefined;
  if (!hasSubtitle) {
    height = Math.max(target, m.titleHeight + 2 * minVertical);
    titleY = (height - m.titleHeight) / 2;
  } else {
    const th = m.titleHeight,
      sh = m.subtitleHeight!,
      tb = m.titleBaseline ?? th,
      sb = m.subtitleBaseline ?? sh;
    const ty = (three ? (dense ? 22 : 28) : dense ? 28 : 32) - tb,
      sy = (three ? (dense ? 42 : 48) : dense ? 48 : 52) + density * 2 - sb;
    const overlap = Math.max(ty + th - sy, 0) / 2,
      idealTitle = ty - overlap,
      idealSub = sy + overlap;
    const compact =
      idealTitle < minVertical || idealSub + sh + minVertical > target;
    height = compact ? 2 * minVertical + th + sh : target;
    titleY = compact ? minVertical : idealTitle;
    subtitleY = compact ? minVertical + th : idealSub;
  }
  const align = m.alignment ?? 'threeLine';
  const offset = (h: number, isLeading: boolean) => {
    switch (align) {
      case 'threeLine':
        return three ? 14 : (height - h) / 2;
      case 'titleHeight':
        return height > 72
          ? 16
          : isLeading
            ? Math.min((height - h) / 2, 16)
            : (height - h) / 2;
      case 'top':
        return 14;
      case 'center':
        return (height - h) / 2;
      case 'bottom':
        return height - h - 14;
    }
  };
  return {
    size: [width, height],
    dry: [width, height],
    title: {
      size: [textWidth, m.titleHeight],
      offset: [rtl ? end : start, titleY],
    },
    subtitle: hasSubtitle
      ? {
          size: [textWidth, m.subtitleHeight!],
          offset: [rtl ? end : start, subtitleY!],
        }
      : null,
    leading: leading
      ? {
          size: leading,
          offset: [rtl ? width - leading[0] : 0, offset(leading[1], true)],
        }
      : null,
    trailing: trailing
      ? {
          size: trailing,
          offset: [rtl ? 0 : width - trailing[0], offset(trailing[1], false)],
        }
      : null,
    textWidth,
  };
}
export function sourceHighlightAlpha(progress: number, endAlpha: number) {
  'worklet';
  return Math.round(endAlpha * progress);
}
