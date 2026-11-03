import { cubic } from '@/theme/source-motion';
import { historyDismissRelease } from '@/utils/history-dismiss';

/** Flutter M3 floating SnackBar的控制器采样；reverseHeight仅在到达端点后切换。
 * raw为0…1，输出透明度及包含上下margin的高度比例。读屏时仅跳过绘制动画。
 */
export function sourceToastFrame(
  raw: number,
  reverseHeight: boolean,
  accessibleNavigation = false,
) {
  'worklet';
  if (accessibleNavigation) return { opacity: 1, heightFactor: 1 };
  const value = Math.max(0, Math.min(1, raw));
  return {
    opacity: cubic(
      Math.max(0, Math.min(1, (value - 0.4) / (0.6 - 0.4))),
      0.6,
      0.04,
      0.98,
      0.335,
    ),
    heightFactor: reverseHeight
      ? value > 0
        ? 1
        : 0
      : cubic(value, 0.77, 0, 0.175, 1),
  };
}

/** Source threshold用未缩放TextPainter(labelLarge)宽度，按钮自身仍按文字缩放。
 * width为整个MediaQuery逻辑宽度，labelWidth为未缩放的14pt/500字重字形宽度。
 */
export function sourceToastActionLayout(
  width: number,
  labelWidth: number,
  hasAction: boolean,
  fontScale: number,
) {
  const barWidth = width > 840 ? 600 : width - 30;
  const scale = Math.max(1, Math.min(3, fontScale));
  return {
    barWidth,
    overflow: hasAction && (labelWidth + 8) / barWidth > 0.25,
    paddingHorizontal: scale < 2 ? 12 - 4 * (scale - 1) : 8 - 4 * (scale - 2),
    paddingVertical: scale < 2 ? 8 * (2 - scale) : 0,
  };
}

/** Dismissible.down与历史左滑共用原版700/400阈值、1/300速度和200ms控制器。
 * vx/vy单位为逻辑点/秒；只交换轴和正方向，不改变释放规则。
 */
export function sourceToastDismissRelease(
  progress: number,
  vx: number,
  vy: number,
) {
  return historyDismissRelease(progress, -vy, vx);
}
