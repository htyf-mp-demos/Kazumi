// Copyright 2014 The Flutter Authors. All rights reserved.
// Source NestedScrollView/ScrollPhysics algorithms. BSD-3-Clause:
// docs/licenses/flutter.txt. Reference: test-support/source-nested-scroll/.

export type SourceScrollPosition = {
  pixels: number;
  min: number;
  max: number;
  viewport: number;
  physics: 'clamp' | 'bounce';
};
export type SourceNestedPositions = {
  outer: SourceScrollPosition;
  /** Only positions attached to the current viewport/transition participate. */
  inner: SourceScrollPosition[];
  floatHeader: boolean;
  direction?: 'forward' | 'reverse';
};
const precision = 1e-10;

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.max(min, Math.min(max, value));
}
function boundary(position: SourceScrollPosition, value: number) {
  'worklet';
  if (position.physics === 'bounce') return 0;
  const { pixels, min, max } = position;
  if (value < pixels && pixels <= min) return value - pixels;
  if (max <= pixels && pixels < value) return value - pixels;
  if (value < min && min < pixels) return value - min;
  if (pixels < max && max < value) return value - max;
  return 0;
}

/** Position adapter used by ballistic activities; caller owns a mutable copy. */
export function sourceApplyScrollPixels(
  position: SourceScrollPosition,
  value: number,
) {
  'worklet';
  if (value === position.pixels) return 0;
  const overflow = boundary(position, value);
  position.pixels = value - overflow;
  return overflow;
}
/** RangeMaintainingScrollPhysics with the normal parent's new-pixel result. */
export function sourceScrollResize(
  old: SourceScrollPosition,
  next: SourceScrollPosition,
  velocity: number,
) {
  'worklet';
  let maintain = true,
    enforce = true;
  if (velocity !== 0) {
    maintain = false;
    enforce = false;
  }
  if (old.min === next.min && old.max === next.max) maintain = false;
  if (old.pixels !== next.pixels) {
    maintain = false;
    if (
      Number.isFinite(old.min) &&
      Number.isFinite(old.max) &&
      Number.isFinite(next.min) &&
      Number.isFinite(next.max)
    )
      enforce = false;
  }
  if (old.pixels < old.min || old.pixels > old.max) enforce = false;
  if (maintain) {
    if (old.pixels < old.min && next.min > old.min)
      return next.min - (old.min - old.pixels);
    if (old.pixels > old.max && next.max < old.max)
      return next.max + (old.pixels - old.max);
  }
  return enforce ? clamp(next.pixels, next.min, next.max) : next.pixels;
}
function physicsOffset(position: SourceScrollPosition, delta: number) {
  'worklet';
  const { pixels, min, max, viewport } = position;
  if (position.physics !== 'bounce' || (pixels >= min && pixels <= max))
    return delta;
  const start = Math.max(min - pixels, 0),
    end = Math.max(pixels - max, 0);
  const outside = Math.max(start, end);
  const easing = (start > 0 && delta < 0) || (end > 0 && delta > 0);
  const fraction = (easing ? outside - Math.abs(delta) : outside) / viewport;
  const gamma = Math.pow(1 - fraction, 2) * 0.52;
  let magnitude = Math.abs(delta),
    total = 0;
  if (outside > 0) {
    const toLimit = outside / gamma;
    if (magnitude < toLimit) return Math.sign(delta) * magnitude * gamma;
    total += outside;
    magnitude -= toLimit;
  }
  return Math.sign(delta) * (total + magnitude);
}

/** Mutating primitives match the framework's position ownership. Public entry
 * points copy the supplied state so React/SharedValue snapshots stay immutable. */
function clampedDrag(position: SourceScrollPosition, delta: number) {
  'worklet';
  const min = delta < 0 ? -Infinity : Math.min(position.min, position.pixels);
  const max =
    delta > 0
      ? Infinity
      : position.pixels < 0
        ? 0
        : Math.max(position.max, position.pixels);
  const old = position.pixels;
  const proposed = clamp(old - delta, min, max);
  if (proposed === old) return delta;
  position.pixels = proposed - boundary(position, proposed);
  const result = delta + (position.pixels - old);
  return Math.abs(result) < precision ? 0 : result;
}
function fullDrag(position: SourceScrollPosition, delta: number) {
  'worklet';
  const proposed = position.pixels - physicsOffset(position, delta);
  if (Math.abs(position.pixels - proposed) < precision) return;
  position.pixels = proposed - boundary(position, proposed);
}
function copyPositions(state: SourceNestedPositions): SourceNestedPositions {
  'worklet';
  return {
    ...state,
    outer: { ...state.outer },
    inner: state.inner.map(position => ({ ...position })),
  };
}

/** _NestedScrollCoordinator.applyUserOffset, before release/ballistic settling.
 * Positive delta is a finger dragging down; negative delta collapses the header.
 * Multiple attached positions keep their own overflow/remainder, as in Flutter. */
export function sourceNestedDrag(
  state: SourceNestedPositions,
  delta: number,
): SourceNestedPositions {
  'worklet';
  if (delta === 0) return state;
  const next = copyPositions(state);
  next.direction = delta > 0 ? 'forward' : 'reverse';
  if (!next.inner.length) fullDrag(next.outer, delta);
  else if (delta < 0) {
    let outerDelta = delta;
    for (const inner of next.inner)
      if (inner.pixels < 0)
        outerDelta = Math.max(outerDelta, clampedDrag(inner, delta));
    if (Math.abs(outerDelta) > precision) {
      const innerDelta = clampedDrag(next.outer, outerDelta);
      if (innerDelta !== 0)
        for (const inner of next.inner) fullDrag(inner, innerDelta);
    }
  } else {
    const innerDelta = next.floatHeader
      ? clampedDrag(next.outer, delta)
      : delta;
    if (innerDelta !== 0) {
      const overscrolls = next.inner.map(inner =>
        clampedDrag(inner, innerDelta),
      );
      let outerDelta = Math.max(0, ...overscrolls);
      if (outerDelta !== 0) outerDelta -= clampedDrag(next.outer, outerDelta);
      next.inner.forEach((inner, i) => {
        const remaining = overscrolls[i] - outerDelta;
        if (remaining > 0) fullDrag(inner, remaining);
      });
    }
  }
  return next;
}

function clampedPointer(position: SourceScrollPosition, delta: number) {
  'worklet';
  const min = delta > 0 ? -Infinity : Math.min(position.min, position.pixels);
  const max = delta < 0 ? Infinity : Math.max(position.max, position.pixels);
  const proposed = clamp(position.pixels + delta, min, max);
  const used = proposed - position.pixels;
  if (used === 0) return delta;
  position.pixels = proposed;
  return delta - used;
}

/** Pointer-scroll distribution, before Source's subsequent goBallistic(0).
 * Its sign and overscroll rules differ from finger drags: positive is up. */
export function sourceNestedPointer(
  state: SourceNestedPositions,
  delta: number,
): SourceNestedPositions {
  'worklet';
  if (delta === 0) return state;
  const next = copyPositions(state);
  next.direction = delta < 0 ? 'forward' : 'reverse';
  if (!next.inner.length) clampedPointer(next.outer, delta);
  else if (delta > 0) {
    let outerDelta = delta;
    for (const inner of next.inner)
      if (inner.pixels < 0)
        outerDelta = Math.max(outerDelta, clampedPointer(inner, delta));
    if (outerDelta !== 0) {
      const innerDelta = clampedPointer(next.outer, outerDelta);
      if (innerDelta !== 0)
        for (const inner of next.inner) clampedPointer(inner, innerDelta);
    }
  } else {
    const innerDelta = next.floatHeader
      ? clampedPointer(next.outer, delta)
      : delta;
    if (innerDelta !== 0) {
      let outerDelta = 0;
      for (const inner of next.inner)
        outerDelta = Math.min(outerDelta, clampedPointer(inner, innerDelta));
      if (outerDelta !== 0) clampedPointer(next.outer, outerDelta);
    }
  }
  return next;
}

/** Exact combined metrics used by Source's independent inner/outer ballistic
 * activities. Keeping the correction range avoids a single-total-offset model
 * that behaves differently when header and inner positions are both nonzero. */
export function sourceNestedMetrics(
  outer: SourceScrollPosition,
  inner: SourceScrollPosition,
  velocity: number,
) {
  'worklet';
  let pixels: number,
    minRange: number,
    maxRange: number,
    correctionOffset: number;
  let extra = 0;
  if (inner.pixels === inner.min) {
    pixels = clamp(outer.pixels, outer.min, outer.max);
    minRange = outer.min;
    maxRange = outer.max;
    correctionOffset = 0;
  } else {
    pixels =
      inner.pixels -
      inner.min +
      (inner.pixels < inner.min ? outer.min : outer.max);
    if (velocity > 0 && inner.pixels > inner.min) {
      extra = outer.max - outer.pixels;
      minRange = pixels;
      maxRange = pixels + extra;
      correctionOffset = outer.pixels - pixels;
    } else if (velocity < 0 && inner.pixels < inner.min) {
      extra = outer.pixels - outer.min;
      minRange = pixels - extra;
      maxRange = pixels;
      correctionOffset = outer.pixels - pixels;
    } else {
      if (velocity > 0) extra = outer.min - outer.pixels;
      else if (velocity < 0) extra = outer.pixels - (outer.max - outer.min);
      minRange = outer.min;
      maxRange = outer.max + extra;
      correctionOffset = 0;
    }
  }
  return {
    min: outer.min,
    max: outer.max + inner.max - inner.min + extra,
    pixels,
    viewport: outer.viewport,
    minRange,
    maxRange,
    correctionOffset,
  };
}

export function sourceNestOffset(
  value: number,
  outer: SourceScrollPosition,
  target: SourceScrollPosition,
  isOuter = false,
) {
  'worklet';
  if (isOuter) return clamp(value, outer.min, outer.max);
  if (value < outer.min) return value - outer.min + target.min;
  if (value > outer.max) return value - outer.max + target.min;
  return target.min;
}
export function sourceUnnestOffset(
  value: number,
  outer: SourceScrollPosition,
  source: SourceScrollPosition,
  isOuter = false,
) {
  'worklet';
  if (isOuter) return clamp(value, outer.min, outer.max);
  return value - source.min + (value < source.min ? outer.min : outer.max);
}
