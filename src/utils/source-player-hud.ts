/** Dart Duration getters truncate toward zero; % is Euclidean. */
export function sourcePlayerDuration(milliseconds: number) {
  const part = (unit: number, mod: number) =>
    String(((Math.trunc(milliseconds / unit) % mod) + mod) % mod).padStart(
      2,
      '0',
    );
  const h = part(3600000, 24),
    m = part(60000, 60),
    s = part(1000, 60);
  return h === '00' ? `${m}:${s}` : `${h}:${m}:${s}`;
}
export function sourceSeekHud(
  current: number,
  player: number,
  duration: number,
  direction: number,
  cancel: boolean,
) {
  const effective = current === player ? direction : current > player ? 1 : -1;
  const durationMs = Math.trunc(duration);
  return {
    forward: effective >= 0,
    icon: cancel ? 'close' : effective >= 0 ? 'fastForward' : 'fastRewind',
    primary: cancel
      ? '松开取消'
      : `${effective >= 0 ? '+' : '-'}${sourcePlayerDuration(Math.abs(Math.trunc(current) - Math.trunc(player)))}`,
    secondary: cancel
      ? '移回画面继续调整'
      : `${sourcePlayerDuration(current)} / ${sourcePlayerDuration(duration)}`,
    progress:
      durationMs <= 0
        ? 0
        : Math.max(0, Math.min(1, Math.trunc(current) / durationMs)),
  };
}
export function sourceAdjustmentHud(
  type: 'brightness' | 'volume',
  value: number,
) {
  const progress = Math.max(
    0,
    Math.min(1, type === 'brightness' ? value : value / 100),
  );
  const percent = Math.floor(progress * 100 + 0.5);
  const icon =
    type === 'brightness'
      ? percent <= 8
        ? 'brightnessLow'
        : percent < 55
          ? 'brightnessMedium'
          : 'brightnessHigh'
      : percent <= 0
        ? 'volumeOff'
        : percent < 45
          ? 'volumeDown'
          : 'volumeUp';
  return { progress, percent, icon };
}
/** Original HudSliderTrackShape, logical geometry before SVG/native raster. */
export function sourceHudTrack(
  width: number,
  height: number,
  progress: number,
  rtl = false,
) {
  const left = 2,
    right = width - 2,
    top = (height - 32) / 2;
  const inset = Math.min(6, (right - left) / 2),
    a = left + inset,
    b = right - inset;
  const thumb = Math.max(
    a,
    Math.min(b, a + (b - a) * (rtl ? 1 - progress : progress)),
  );
  const gap = Math.min(6, thumb - left, right - thumb);
  const leftEnd = Math.max(left, Math.min(right, thumb - gap));
  const rightStart = Math.max(left, Math.min(right, thumb + gap));
  return {
    left,
    right,
    top,
    bottom: top + 32,
    effectiveLeft: a,
    effectiveRight: b,
    thumb,
    leftEnd,
    rightStart,
    rtl,
  };
}
