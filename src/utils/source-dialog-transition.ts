import { cubic } from '@/theme/source-motion';
export function sourceDialogContentOpacity(progress: number) {
  'worklet';
  return cubic(progress, 0, 0, 0.58, 1);
}
export function sourceDialogBarrierAlpha(progress: number) {
  'worklet';
  return Math.round(138 * cubic(progress, 0.25, 0.1, 0.25, 1));
}
