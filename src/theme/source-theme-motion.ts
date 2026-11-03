import type { ThemePalette } from './colors';
import {
  sourceRgba,
  sourceRgbaHex,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';
import {
  sourceInkClock,
  animateSourceInkClock,
  tickSourceInkClock,
  type SourceInkClock,
} from '@/utils/source-ink-ripple';

export type ThemeColorRole = Exclude<
  keyof ThemePalette,
  'cardOverlay' | 'scrim' | 'scrollbarThumb'
>;
export type SourceThemeValue = {
  roles: Record<ThemeColorRole, SourceRgba>;
  dark: boolean;
  fontToken: boolean;
};
export type SourceThemeMotion = {
  begin: SourceThemeValue;
  end: SourceThemeValue;
  clock: SourceInkClock;
};
/** Projection of the app's currently mapped ColorScheme/scaffold roles. Full
 * ThemeData equality, typography and nested widget interpolation remain separate. */
export function sourceThemeTarget(
  palette: ThemePalette,
  dark: boolean,
  fontToken: boolean,
): SourceThemeValue {
  'worklet';
  const roles = {} as SourceThemeValue['roles'];
  for (const key of Object.keys(palette) as (keyof ThemePalette)[]) {
    if (key !== 'cardOverlay' && key !== 'scrim' && key !== 'scrollbarThumb')
      roles[key] = sourceRgba(palette[key]);
  }
  return { roles, dark, fontToken };
}
export function sourceThemeMotion(target: SourceThemeValue): SourceThemeMotion {
  'worklet';
  return { begin: target, end: target, clock: sourceInkClock() };
}
export function sourceThemeValue(state: SourceThemeMotion): SourceThemeValue {
  'worklet';
  const t = state.clock.value;
  if (t === 0) return state.begin;
  if (t === 1) return state.end;
  const roles = {} as SourceThemeValue['roles'];
  for (const key of Object.keys(state.begin.roles) as ThemeColorRole[]) {
    roles[key] = state.begin.roles[key].map((v, i) =>
      Math.max(0, Math.min(1, v * (1 - t) + state.end.roles[key][i] * t)),
    ) as unknown as SourceRgba;
  }
  return {
    roles,
    dark: t < 0.5 ? state.begin.dark : state.end.dark,
    fontToken: t < 0.5 ? state.begin.fontToken : state.end.fontToken,
  };
}
export function retargetSourceTheme(
  state: SourceThemeMotion,
  target: SourceThemeValue,
  reduced: boolean,
): SourceThemeMotion {
  'worklet';
  if (
    state.end.dark === target.dark &&
    state.end.fontToken === target.fontToken &&
    (Object.keys(target.roles) as ThemeColorRole[]).every(k =>
      target.roles[k].every((v, i) => v === state.end.roles[k][i]),
    )
  )
    return state;
  return {
    begin: sourceThemeValue(state),
    end: target,
    clock: animateSourceInkClock(sourceInkClock(), 1, 200, true, reduced),
  };
}
export function tickSourceTheme(
  state: SourceThemeMotion,
  timestamp: number,
): SourceThemeMotion {
  'worklet';
  const clock = tickSourceInkClock(state.clock, timestamp);
  return clock === state.clock ? state : { ...state, clock };
}
/** Preserve six-digit opaque colors: existing callers append their own alpha.
 * This RN color boundary rounds; raw roles above remain available for retargets.
 * Scrollbar and overlay values retain the existing target adapter defaults. */
export function sourceThemePalette(value: SourceThemeValue): ThemePalette {
  'worklet';
  const palette = {} as ThemePalette;
  for (const key of Object.keys(value.roles) as ThemeColorRole[])
    palette[key] = sourceRgbaHex(value.roles[key]).slice(0, 7);
  return {
    ...palette,
    cardOverlay: 'rgba(0,0,0,0.68)',
    scrim: 'rgba(0,0,0,0.42)',
    scrollbarThumb: value.dark ? '#ffffff80' : '#00000059',
  };
}
