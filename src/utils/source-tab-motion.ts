// Copyright 2014 The Flutter Authors. All rights reserved.
// Adapted from the installed Source Flutter tabs.dart tab/page animation methods.
// BSD-3-Clause: docs/licenses/flutter.txt; exact source and Dart reference cases
// are retained under test-support/source-tab-motion/.

export type SourceTabMotion = {
  index: number;
  previousIndex: number;
  indexIsChanging: boolean;
  completed?: boolean;
};

/** _tabScrollOffset with Source's fixed-width weekday tabs and zero padding.
 * Flutter measures logical scroll distance from the leading edge in either
 * direction, so the normalized center formula is identical for LTR and RTL. */
export function sourceTabCenteredOffset(
  index: number,
  tabWidth: number,
  viewport: number,
  count = 7,
) {
  return Math.max(
    0,
    Math.min(
      Math.max(0, count * tabWidth - viewport),
      (index + 0.5) * tabWidth - viewport / 2,
    ),
  );
}

/** _scrollToControllerValue interpolates already-clamped neighboring centers,
 * rather than clamping the center of a fractional index afterwards. */
export function sourceTabStripOffset(
  index: number,
  value: number,
  tabWidth: number,
  viewport: number,
  count = 7,
) {
  const center = (day: number) =>
    sourceTabCenteredOffset(day, tabWidth, viewport, count);
  const middle = center(index);
  const leading = index > 0 ? center(index - 1) : middle;
  const trailing = index < count - 1 ? center(index + 1) : middle;
  const delta = value - index;
  if (delta === -1) return leading;
  if (delta === 1) return trailing;
  if (delta === 0) return middle;
  return delta < 0
    ? middle + (leading - middle) * -delta
    : middle + (trailing - middle) * delta;
}

/** Installed Flutter Cubic(0.25,0.1,0.25,1), including its 0.001 x-error
 * binary-search rule. Using the same control points with a different solver
 * can produce different intermediate positions. */
export function sourceTabEase(t: number): number {
  if (Number.isNaN(t)) throw Error('t must not be NaN');
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cubic = (a: number, b: number, m: number) =>
    3 * a * (1 - m) * (1 - m) * m + 3 * b * (1 - m) * m * m + m * m * m;
  let start = 0,
    end = 1;
  while (true) {
    const midpoint = (start + end) / 2;
    const estimate = cubic(0.25, 0.25, midpoint);
    if (Math.abs(t - estimate) < 0.001) return cubic(0.1, 1, midpoint);
    if (estimate < t) start = midpoint;
    else end = midpoint;
  }
}

/** TabBarView._warpToCurrentIndex / _warpToNonAdjacentTab. The indicator
 * travels the full logical distance; the retained pages only travel one page.
 * A new transition starts after restoring a cancelled transition's children. */
export function sourceTabPagePlan(
  previousIndex: number,
  index: number,
  page: number,
  count = 7,
) {
  const order = Array.from({ length: count }, (_, day) => day);
  if (page === index)
    return { order, jump: null, from: page, to: index, animate: false };
  const adjacent = Math.abs(index - previousIndex) === 1;
  const initialPage = index > previousIndex ? index - 1 : index + 1;
  if (!adjacent) {
    [order[initialPage], order[previousIndex]] = [
      order[previousIndex],
      order[initialPage],
    ];
  }
  return {
    order,
    jump: adjacent ? null : initialPage,
    from: adjacent ? page : initialPage,
    to: index,
    animate: true,
  };
}

/** _ChangeAnimation/_DragAnimation and _TabStyle's selected-color weight.
 * Tap progress can exceed [0,1] when interrupted. Color.lerp clamps channels,
 * rather than clamping that progress in advance. */
export function sourceTabColorWeight(
  value: number,
  controller: SourceTabMotion,
  tab: number,
  count = 7,
) {
  if (controller.indexIsChanging) {
    const progress =
      Math.abs(value - controller.index) /
      Math.abs(controller.index - controller.previousIndex);
    if (tab === controller.index) return 1 - progress;
    if (tab === controller.previousIndex) return progress;
    return 0;
  }
  if (Math.abs(tab - controller.index) > 1) return 0;
  const bounded = Math.max(0, Math.min(count - 1, value));
  return 1 - Math.max(0, Math.min(1, Math.abs(bounded - tab)));
}

/** Source Color.lerp for the opaque sRGB palette used by weekday labels. */
export function sourceTabLabelColor(
  unselected: string,
  selected: string,
  weight: number,
) {
  const channels = [1, 3, 5].map(offset => {
    const a = parseInt(unselected.slice(offset, offset + 2), 16) / 255;
    const b = parseInt(selected.slice(offset, offset + 2), 16) / 255;
    return Math.round(Math.max(0, Math.min(1, a + (b - a) * weight)) * 255)
      .toString(16)
      .padStart(2, '0');
  });
  return '#' + channels.join('');
}

/** Flutter's two indicator edges use different sine interpolations. The input
 * is TabController.animation.value, after the controller's ease curve. */
export function sourceElasticTabEdges(
  value: number,
  controller: SourceTabMotion,
  width: number,
  count = 7,
  rtl = false,
): { left: number; right: number } {
  const clamp = (n: number) => Math.max(0, Math.min(count - 1, n));
  const index = controller.index;
  let progressLeft = Math.abs(index - value);
  const to =
    progressLeft === 0 || !controller.indexIsChanging
      ? clamp(rtl ? Math.floor(value) : Math.ceil(value))
      : index;
  const from =
    progressLeft === 0 || !controller.indexIsChanging
      ? clamp(rtl ? to + 1 : to - 1)
      : controller.previousIndex;
  const fromLeft = (rtl ? count - 1 - from : from) * width;
  const toLeft = (rtl ? count - 1 - to : to) * width;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const linearLeft = lerp(fromLeft, toLeft, Math.abs(value - from));
  if (controller.completed)
    return { left: linearLeft, right: linearLeft + width };
  if (controller.indexIsChanging) {
    const delta = Math.abs(index - controller.previousIndex);
    if (delta !== 0) progressLeft /= delta;
  }
  const progress = controller.indexIsChanging
    ? 1 - Math.max(0, Math.min(1, progressLeft))
    : Math.abs(index - value);
  if (progress === 1) return { left: linearLeft, right: linearLeft + width };
  const movingRight = rtl
    ? controller.indexIsChanging
      ? value > index
      : index > value
    : controller.indexIsChanging
      ? index > value
      : value > index;
  const accelerate = 1 - Math.cos((progress * Math.PI) / 2);
  const decelerate = Math.sin((progress * Math.PI) / 2);
  const leftFraction = movingRight ? accelerate : decelerate;
  const rightFraction = movingRight ? decelerate : accelerate;
  if (controller.indexIsChanging || movingRight) {
    return {
      left: lerp(fromLeft, toLeft, leftFraction),
      right: lerp(fromLeft + width, toLeft + width, rightFraction),
    };
  }
  return {
    left: lerp(toLeft, fromLeft, leftFraction),
    right: lerp(toLeft + width, fromLeft + width, rightFraction),
  };
}
