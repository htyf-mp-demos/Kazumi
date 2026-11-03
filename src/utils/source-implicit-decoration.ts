import { easeInOutCubicEmphasized } from '@/theme/source-motion';
export type SourceRgba = readonly [number, number, number, number];
export type SourceDecoration = {
  color: SourceRgba;
  border: SourceRgba;
  radius: number;
};
export type SourceImplicitDecoration = {
  begin: SourceDecoration;
  end: SourceDecoration;
  value: number;
  duration: number;
  runDuration: number;
  anchor: number | null;
  running: boolean;
  emphasized: boolean;
};
export function sourceRgba(hex: string): SourceRgba {
  'worklet';
  if (hex === 'transparent') return [0, 0, 0, 0];
  let text = hex.slice(1);
  if (text.length === 3)
    text = text
      .split('')
      .map(c => c + c)
      .join('');
  return [
    parseInt(text.slice(0, 2), 16) / 255,
    parseInt(text.slice(2, 4), 16) / 255,
    parseInt(text.slice(4, 6), 16) / 255,
    text.length === 8 ? parseInt(text.slice(6, 8), 16) / 255 : 1,
  ];
}
export function sourceRgbaHex(color: SourceRgba) {
  'worklet';
  return (
    '#' +
    color
      .map(c =>
        Math.round(Math.max(0, Math.min(1, c)) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function lerpColor(a: SourceRgba, b: SourceRgba, t: number): SourceRgba {
  'worklet';
  return a.map((v, i) =>
    Math.max(0, Math.min(1, v * (1 - t) + b[i] * t)),
  ) as unknown as SourceRgba;
}
function equal(a: SourceDecoration, b: SourceDecoration) {
  'worklet';
  return (
    a.radius === b.radius &&
    a.color.every((v, i) => v === b.color[i]) &&
    a.border.every((v, i) => v === b.border[i])
  );
}
export function sourceImplicitDecoration(
  target: SourceDecoration,
  emphasized: boolean,
): SourceImplicitDecoration {
  'worklet';
  return {
    begin: target,
    end: target,
    value: 0,
    duration: 220,
    runDuration: 220,
    anchor: null,
    running: false,
    emphasized,
  };
}
export function sourceDecorationValue(
  state: SourceImplicitDecoration,
): SourceDecoration {
  'worklet';
  const t = state.emphasized
    ? easeInOutCubicEmphasized(state.value)
    : state.value;
  if (t === 0) return state.begin;
  if (t === 1) return state.end;
  return {
    color: lerpColor(state.begin.color, state.end.color, t),
    border: lerpColor(state.begin.border, state.end.border, t),
    // BorderRadiusGeometry.lerp uses a.add((b.subtract(a)) * t), unlike Color.
    radius: state.begin.radius + (state.end.radius - state.begin.radius) * t,
  };
}
/** Source ImplicitlyAnimatedWidgetState: a changed target restarts the complete
 * duration from the last evaluated (unrounded) decoration. Duration-only
 * updates do not restart/retime an existing simulation. */
export function retargetSourceDecoration(
  state: SourceImplicitDecoration,
  target: SourceDecoration,
  duration: number,
): SourceImplicitDecoration {
  'worklet';
  if (equal(state.end, target))
    return state.duration === duration ? state : { ...state, duration };
  return {
    ...state,
    begin: sourceDecorationValue(state),
    end: target,
    duration,
    runDuration: duration,
    value: duration === 0 ? 1 : 0,
    anchor: null,
    running: duration > 0,
  };
}
/** Ticker timestamps are the host boundary. Muting suppresses value ticks but
 * retains the elapsed epoch so the next visible tick catches up. */
export function tickSourceDecoration(
  state: SourceImplicitDecoration,
  time: number,
  enabled = true,
): SourceImplicitDecoration {
  'worklet';
  if (!state.running) return state;
  if (state.anchor === null) return { ...state, anchor: time };
  if (!enabled) return state;
  const value = Math.max(
    0,
    // Flutter _InterpolationSimulation divides elapsed seconds by duration
    // seconds. Preserve that operation order at the curve's shared midpoint.
    Math.min(1, (time - state.anchor) / 1000 / (state.runDuration / 1000)),
  );
  return { ...state, value, running: time - state.anchor <= state.runDuration };
}
export type SourceRuleCardPalette = {
  surface: string;
  secondary: string;
  secondaryContainer: string;
  primarySoft: string;
};
export type SourceRuleCardRawPalette = {
  [K in keyof SourceRuleCardPalette]: SourceRgba;
};
export function sourceRuleCardDecorations(
  selected: boolean,
  installed: boolean,
  p: SourceRuleCardPalette,
  raw?: SourceRuleCardRawPalette,
) {
  'worklet';
  return {
    outer: {
      color: selected
        ? (raw?.secondaryContainer ?? sourceRgba(p.secondaryContainer))
        : (raw?.surface ?? sourceRgba(p.surface)),
      border: selected
        ? (raw?.secondary ?? sourceRgba(p.secondary))
        : sourceRgba('transparent'),
      radius: selected ? 20 : 28,
    },
    badge: {
      color:
        selected || installed
          ? (raw?.secondaryContainer ?? sourceRgba(p.secondaryContainer))
          : (raw?.primarySoft ?? sourceRgba(p.primarySoft)),
      border: sourceRgba('transparent'),
      radius: installed ? 24 : 16,
    },
  };
}
