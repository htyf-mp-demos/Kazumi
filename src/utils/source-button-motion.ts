import { cubic } from '@/theme/source-motion';
import { sourceRgba, type SourceRgba } from './source-implicit-decoration';
import {
  sourceInkClock,
  animateSourceInkClock,
  tickSourceInkClock,
  type SourceInkClock,
} from './source-ink-ripple';
type ColorTween = {
  begin: SourceRgba;
  end: SourceRgba;
  token: string;
  clock: SourceInkClock;
};
type ScalarTween = { begin: number; end: number; clock: SourceInkClock };
export type SourceButtonTextTarget = {
  foreground: SourceRgba;
  systemFont: boolean;
};
type TextTween = ColorTween & {
  beginSystemFont: boolean;
  endSystemFont: boolean;
};
export type SourceButtonMotion = {
  text: TextTween;
  icon: ColorTween;
  elevation: ScalarTween;
};
/** Source200ms linear text/icon colors and independent fastOutSlowIn elevation.
 * Tokens represent target TextStyle/ThemeData identity in the current adapter;
 * full ThemeData interpolation/font/raster remain separate acceptance work. */
export function sourceButtonMotion(
  color: string,
  elevation: number,
  textToken: string,
  iconToken: string,
  textStyle?: SourceButtonTextTarget,
): SourceButtonMotion {
  'worklet';
  const rgba = textStyle?.foreground ?? sourceRgba(color);
  return {
    text: {
      begin: rgba,
      end: rgba,
      token: textToken,
      clock: sourceInkClock(),
      beginSystemFont: textStyle?.systemFont ?? false,
      endSystemFont: textStyle?.systemFont ?? false,
    },
    icon: { begin: rgba, end: rgba, token: iconToken, clock: sourceInkClock() },
    elevation: { begin: elevation, end: elevation, clock: sourceInkClock() },
  };
}
function textFamily(c: TextTween) {
  'worklet';
  return c.clock.value < 0.5 ? c.beginSystemFont : c.endSystemFont;
}
function colorValue(c: ColorTween): SourceRgba {
  'worklet';
  const t = c.clock.value;
  if (t === 0) return c.begin;
  if (t === 1) return c.end;
  return c.begin.map((v, i) =>
    Math.max(0, Math.min(1, v * (1 - t) + c.end[i] * t)),
  ) as unknown as SourceRgba;
}
function scalarValue(s: ScalarTween) {
  'worklet';
  const t = cubic(s.clock.value, 0.4, 0, 0.2, 1);
  return s.begin + (s.end - s.begin) * t;
}
function retargetColor(
  c: ColorTween,
  target: SourceRgba,
  token: string,
  reduced: boolean,
): ColorTween {
  'worklet';
  if (c.token === token && c.end.every((v, i) => v === target[i])) return c;
  return {
    begin: colorValue(c),
    end: target,
    token,
    clock: animateSourceInkClock(sourceInkClock(), 1, 200, true, reduced),
  };
}
/** Retarget independent200ms controllers from their current unrounded value.
 * Reduced motion scales a newly started simulation to5%; same targets retain it. */
export function retargetSourceButtonMotion(
  s: SourceButtonMotion,
  color: string,
  elevation: number,
  textToken: string,
  iconToken: string,
  reduced: boolean,
  textStyle?: SourceButtonTextTarget,
): SourceButtonMotion {
  'worklet';
  const rgba = textStyle?.foreground ?? sourceRgba(color);
  const systemFont = textStyle?.systemFont ?? false;
  const text = retargetColor(s.text, rgba, textToken, reduced);
  return {
    text:
      text === s.text && s.text.endSystemFont === systemFont
        ? s.text
        : {
            ...text,
            begin: colorValue(s.text),
            beginSystemFont: textFamily(s.text),
            endSystemFont: systemFont,
            clock: animateSourceInkClock(
              sourceInkClock(),
              1,
              200,
              true,
              reduced,
            ),
          },
    icon: retargetColor(s.icon, rgba, iconToken, reduced),
    elevation:
      s.elevation.end === elevation
        ? s.elevation
        : {
            begin: scalarValue(s.elevation),
            end: elevation,
            clock: animateSourceInkClock(
              sourceInkClock(),
              1,
              200,
              true,
              reduced,
            ),
          },
  };
}
/** Publish a host frame in milliseconds; muted frames retain values, while
 * resuming catches elapsed time. Idle states retain identity to avoid redraws. */
export function tickSourceButtonMotion(
  s: SourceButtonMotion,
  time: number,
  enabled = true,
): SourceButtonMotion {
  'worklet';
  const textClock = tickSourceInkClock(s.text.clock, time, enabled),
    iconClock = tickSourceInkClock(s.icon.clock, time, enabled),
    elevationClock = tickSourceInkClock(s.elevation.clock, time, enabled);
  if (
    textClock === s.text.clock &&
    iconClock === s.icon.clock &&
    elevationClock === s.elevation.clock
  )
    return s;
  return {
    text: { ...s.text, clock: textClock },
    icon: { ...s.icon, clock: iconClock },
    elevation: {
      ...s.elevation,
      clock: elevationClock,
    },
  };
}
/** Read linear sRGB/alpha channels and curved logical-point elevation. */
export function sourceButtonMotionValue(s: SourceButtonMotion) {
  'worklet';
  return {
    text: colorValue(s.text),
    systemFont: textFamily(s.text),
    icon: colorValue(s.icon),
    elevation: scalarValue(s.elevation),
  };
}
