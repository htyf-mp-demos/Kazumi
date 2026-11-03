import { sourceRgba } from './source-implicit-decoration';
export type SourceButtonBackground = {
  elevation: number | null;
  background: string | null;
};
/** Source build delays opaque→translucent color only when its stored elevation
 * target changes to0. Intervening builds can release the hold; completion asks
 * for a rebuild rather than interpolating the background color. */
export function sourceButtonBackgroundBuild(
  previous: SourceButtonBackground,
  elevation: number,
  background: string,
) {
  const defer =
    previous.elevation !== null &&
    previous.background !== null &&
    previous.elevation !== elevation &&
    previous.background !== background &&
    sourceRgba(previous.background)[3] === 1 &&
    sourceRgba(background)[3] < 1 &&
    elevation === 0;
  const color = defer ? previous.background! : background;
  return { state: { elevation, background: color }, color, defer };
}
