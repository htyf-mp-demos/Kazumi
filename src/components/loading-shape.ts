import morphs from '@/content/loading-morphs.json';
import { easeInOutCubicEmphasized } from '@/theme/source-motion';
export const LOADING_CYCLE_MS = 650 * 7;
/** Exact source Morph.asCubics endpoint pairs; each coordinate lerps linearly. */
export function loadingShapePath(phase: number) {
  'worklet';
  const position = (((phase % 1) + 1) % 1) * morphs.length;
  const index = Math.floor(position),
    progress = easeInOutCubicEmphasized(position % 1);
  const [from, to] = morphs[index];
  let path = '';
  for (let i = 0; i < from.length; i++) {
    const a = from[i],
      b = to[i];
    if (i === 0)
      path = `M${a[0] + (b[0] - a[0]) * progress} ${a[1] + (b[1] - a[1]) * progress}`;
    path += ' C';
    for (let j = 2; j < 8; j++) path += `${a[j] + (b[j] - a[j]) * progress} `;
  }
  return path + 'Z';
}
