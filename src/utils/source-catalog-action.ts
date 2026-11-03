export type SourceCatalogStatus = 'install' | 'update' | 'installed';
export type SourceButtonStates = {
  disabled: boolean;
  pressed: boolean;
  hovered: boolean;
  focused: boolean;
};
/** Source _FilledTonalButtonDefaultsM3 resolution. Independent highlights
 * resolve their own state; the combined overlay drives the current splash. */
export function sourceTonalButtonState(
  s: SourceButtonStates,
  p: { text: string; secondaryContainer: string; onSecondaryContainer: string },
) {
  const opacity = (color: string, alpha: number) =>
    color.slice(0, 7) +
    Math.round(255 * alpha)
      .toString(16)
      .padStart(2, '0');
  return {
    background: s.disabled ? opacity(p.text, 0.12) : p.secondaryContainer,
    foreground: s.disabled ? opacity(p.text, 0.38) : p.onSecondaryContainer,
    overlay: s.pressed
      ? opacity(p.onSecondaryContainer, 0.1)
      : s.hovered
        ? opacity(p.onSecondaryContainer, 0.08)
        : s.focused
          ? opacity(p.onSecondaryContainer, 0.1)
          : null,
    elevation: s.disabled || s.pressed ? 0 : s.hovered ? 1 : 0,
  };
}
/** Source custom Row gap/padding stay fixed at every text scale. */
export function sourceCatalogAction(
  status: SourceCatalogStatus,
  busy: boolean,
) {
  const installing = status === 'install';
  return {
    installed: status === 'installed' && !busy,
    label:
      status === 'installed' && !busy
        ? '已安装'
        : installing
          ? busy
            ? '安装中'
            : '安装'
          : busy
            ? '更新中'
            : '更新',
    icon:
      status === 'installed' && !busy ? 'check' : installing ? 'add' : 'sync',
    busy,
    enabled: !busy && status !== 'installed',
    minimum: [108, 48],
    padding: 16,
    gap: 6,
  } as const;
}
