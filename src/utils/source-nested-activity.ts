// Copyright 2014 The Flutter Authors. All rights reserved.
// Source NestedScrollView ballistic activity ownership and offset corrections.
// BSD-3-Clause: docs/licenses/flutter.txt.
import {
  sourceApplyScrollPixels,
  sourceNestedMetrics,
  sourceNestOffset,
  type SourceNestedPositions,
  type SourceScrollPosition,
} from '@/utils/source-nested-scroll';
import {
  sourceScrollSimulation,
  sampleSourceScroll,
  type SourceScrollSimulation,
} from '@/utils/source-scroll-simulation';

type Activity = {
  mode: 'independent' | 'outer' | 'inner';
  simulation: SourceScrollSimulation;
  startedAt: number;
  velocity: number;
  range: ReturnType<typeof sourceNestedMetrics> | null;
};
export type SourceNestedMotion = {
  outer: Activity | null;
  inner: (Activity | null)[];
  ratio: number;
};

function independent(
  position: SourceScrollPosition,
  velocity: number,
  ratio: number,
  time: number,
): Activity | null {
  'worklet';
  const simulation = sourceScrollSimulation(position, velocity, ratio);
  return simulation
    ? {
        simulation,
        mode: 'independent',
        startedAt: time,
        velocity: sampleSourceScroll(simulation, 0).velocity,
        range: null,
      }
    : null;
}
function outerActivity(
  state: SourceNestedPositions,
  velocity: number,
  ratio: number,
  time: number,
): Activity | null {
  'worklet';
  let selected: SourceScrollPosition | null = null;
  if (velocity !== 0)
    for (const p of state.inner) {
      if (
        selected &&
        (velocity > 0 ? selected.pixels < p.pixels : selected.pixels > p.pixels)
      )
        continue;
      selected = p;
    }
  if (!selected) return independent(state.outer, velocity, ratio, time);
  const range = sourceNestedMetrics(state.outer, selected, velocity);
  const simulation = sourceScrollSimulation(
    { ...range, physics: state.outer.physics },
    velocity,
    ratio,
  );
  if (!simulation || range.minRange === range.maxRange) return null;
  return {
    simulation,
    mode: 'outer',
    startedAt: time,
    velocity: sampleSourceScroll(simulation, 0).velocity,
    range,
  };
}
function innerActivity(
  state: SourceNestedPositions,
  index: number,
  velocity: number,
  ratio: number,
  time: number,
): Activity | null {
  'worklet';
  const position = state.inner[index];
  const metrics = sourceNestedMetrics(state.outer, position, velocity);
  const simulation = sourceScrollSimulation(
    { ...metrics, physics: position.physics },
    velocity,
    ratio,
  );
  return simulation
    ? {
        simulation,
        mode: 'inner',
        startedAt: time,
        velocity: sampleSourceScroll(simulation, 0).velocity,
        range: null,
      }
    : null;
}

export function sourceNestedBallistic(
  state: SourceNestedPositions,
  velocity: number,
  ratio: number,
  time = 0,
): SourceNestedMotion {
  'worklet';
  return {
    ratio,
    outer: outerActivity(state, velocity, ratio, time),
    inner: state.inner.map((_, index) =>
      innerActivity(state, index, velocity, ratio, time),
    ),
  };
}

function advanceActivity(
  activity: Activity | null,
  state: SourceNestedPositions,
  index: number,
  ratio: number,
  time: number,
): Activity | null {
  'worklet';
  if (!activity) return null;
  const position = index < 0 ? state.outer : state.inner[index];
  const sample = sampleSourceScroll(
    activity.simulation,
    time - activity.startedAt,
  );
  let value = sample.x,
    finished = false,
    skip = false;
  if (activity.mode === 'inner')
    value = sourceNestOffset(value, state.outer, position);
  else if (activity.mode === 'outer') {
    const range = activity.range!;
    if (sample.velocity > 0) {
      if (value < range.minRange) skip = true;
      else if (value > range.maxRange) {
        value = range.maxRange;
        finished = true;
      }
    } else if (sample.velocity < 0) {
      if (value > range.maxRange) skip = true;
      else if (value < range.minRange) {
        value = range.minRange;
        finished = true;
      }
    } else {
      value = Math.max(range.minRange, Math.min(range.maxRange, value));
      finished = true;
    }
    value += range.correctionOffset;
  }
  // A skipped range still consumes the simulation's time/velocity, without
  // moving the header. Other attached inner activities continue independently.
  if (!skip) {
    const accepted = Math.abs(sourceApplyScrollPixels(position, value)) < 1e-10;
    if (!accepted || finished) return null; // _tick -> delegate.goIdle
  }
  if (sample.done) return independent(position, 0, ratio, time); // _end -> goBallistic(0)
  return { ...activity, velocity: sample.velocity };
}

/** One deterministic ticker pass, in Source creation order (outer, then each
 * attached inner). Time is seconds; completion may start an independent settle. */
export function sourceAdvanceNested(
  state: SourceNestedPositions,
  motion: SourceNestedMotion,
  time: number,
) {
  'worklet';
  const positions: SourceNestedPositions = {
    ...state,
    outer: { ...state.outer },
    inner: state.inner.map(p => ({ ...p })),
  };
  const outer = advanceActivity(
    motion.outer,
    positions,
    -1,
    motion.ratio,
    time,
  );
  const inner = motion.inner.map((activity, index) =>
    advanceActivity(activity, positions, index, motion.ratio, time),
  );
  return {
    positions,
    motion: { outer, inner, ratio: motion.ratio },
    active: outer !== null || inner.some(a => a !== null),
  };
}

/** Nested activities rebuild with current velocity when their dimensions
 * change. Independent settling stays independent, as in BallisticScrollActivity. */
export function sourceResizeNestedMotion(
  state: SourceNestedPositions,
  motion: SourceNestedMotion,
  time: number,
  outerChanged = true,
  innerChanged?: boolean[],
): SourceNestedMotion {
  'worklet';
  return {
    ratio: motion.ratio,
    outer: !outerChanged
      ? motion.outer
      : !motion.outer
        ? null
        : motion.outer.mode === 'outer'
          ? outerActivity(state, motion.outer.velocity, motion.ratio, time)
          : independent(state.outer, motion.outer.velocity, motion.ratio, time),
    inner: state.inner.map((p, index) => {
      const activity = motion.inner[index];
      if (innerChanged && !innerChanged[index]) return activity;
      if (!activity) return null;
      return activity.mode === 'inner'
        ? innerActivity(state, index, activity.velocity, motion.ratio, time)
        : independent(p, activity.velocity, motion.ratio, time);
    }),
  };
}
