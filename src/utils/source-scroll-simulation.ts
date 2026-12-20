// Copyright 2014 The Flutter Authors. All rights reserved.
// Installed Flutter normal scroll simulations, represented as worklet-safe
// numeric data. BSD-3-Clause: docs/licenses/flutter.txt.
import type { SourceScrollPosition } from '@/utils/source-nested-scroll';

type Tolerance = { distance: number; velocity: number };
type Spring = Tolerance & {
  kind: 'spring';
  end: number;
  r1: number;
  r2: number;
  c1: number;
  c2: number;
};
type Friction = Tolerance & {
  kind: 'friction';
  position: number;
  velocity0: number;
  finalTime: number;
};
type Clamping = {
  kind: 'clamping';
  position: number;
  velocity0: number;
  duration: number;
  distance: number;
};
type Bouncing = {
  kind: 'bouncing';
  springTime: number;
  spring: Spring | null;
  friction: Friction | null;
};
export type SourceScrollSimulation = Spring | Friction | Clamping | Bouncing;
export type SourceScrollSample = { x: number; velocity: number; done: boolean };

function clampTime(value: number) {
  'worklet';
  // dart:ui clampDouble treats NaN as the upper bound.
  return Number.isNaN(value) ? 1 : Math.max(0, Math.min(1, value));
}
function spring(
  position: number,
  end: number,
  velocity: number,
  tolerance: Tolerance,
): Spring {
  'worklet';
  // ScrollPhysics normal default: mass.5, stiffness100, damping ratio1.1.
  const mass = 0.5,
    stiffness = 100,
    damping = 1.1 * 2 * Math.sqrt(mass * stiffness);
  const cmk = damping * damping - 4 * mass * stiffness;
  const r1 = (-damping - Math.sqrt(cmk)) / (2 * mass);
  const r2 = (-damping + Math.sqrt(cmk)) / (2 * mass);
  const distance = position - end;
  const c2 = (velocity - r1 * distance) / (r2 - r1);
  return { kind: 'spring', end, r1, r2, c1: distance - c2, c2, ...tolerance };
}
function springSample(s: Spring, t: number): SourceScrollSample {
  'worklet';
  const displacement =
    s.c1 * Math.pow(Math.E, s.r1 * t) + s.c2 * Math.pow(Math.E, s.r2 * t);
  const velocity =
    s.c1 * s.r1 * Math.pow(Math.E, s.r1 * t) +
    s.c2 * s.r2 * Math.pow(Math.E, s.r2 * t);
  const done =
    Math.abs(displacement) < s.distance && Math.abs(velocity) < s.velocity;
  // ScrollSpringSimulation snaps x when done; dx remains the spring derivative.
  return { x: done ? s.end : s.end + displacement, velocity, done };
}
function frictionSample(s: Friction, t: number): SourceScrollSample {
  'worklet';
  const log = Math.log(0.135);
  const finalX = s.position - s.velocity0 / log;
  const x =
    t > s.finalTime
      ? finalX
      : s.position +
        (s.velocity0 * Math.pow(0.135, t)) / log -
        s.velocity0 / log;
  const velocity = t > s.finalTime ? 0 : s.velocity0 * Math.pow(0.135, t);
  return { x, velocity, done: Math.abs(velocity) < s.velocity };
}
function friction(
  position: number,
  velocity: number,
  tolerance: Tolerance,
): Friction {
  'worklet';
  const value: Friction = {
    kind: 'friction',
    position,
    velocity0: velocity,
    finalTime: Infinity,
    ...tolerance,
  };
  let guess = 0;
  for (let i = 0; i < 10; i++) {
    const v = velocity * Math.pow(0.135, guess);
    guess = guess - v / (v * Math.log(0.135));
  }
  value.finalTime = guess;
  return value;
}
function timeAtX(s: Friction, target: number) {
  'worklet';
  if (target === s.position) return 0;
  const finalX = s.position - s.velocity0 / Math.log(0.135);
  if (
    s.velocity0 === 0 ||
    (s.velocity0 > 0
      ? target < s.position || target > finalX
      : target > s.position || target < finalX)
  )
    return Infinity;
  let guess = 0;
  for (let i = 0; i < 10; i++) {
    const sample = frictionSample(s, guess);
    guess = guess - (sample.x - target) / sample.velocity;
  }
  return guess;
}

/** ScrollPhysics.createBallisticSimulation for Source's normal iOS bouncing
 * and Android/outer clamping profiles. The app supplies no custom/fast spring.
 * Tolerance is in logical pixels and follows the actual device pixel ratio. */
export function sourceScrollSimulation(
  position: SourceScrollPosition,
  velocity: number,
  pixelRatio: number,
): SourceScrollSimulation | null {
  'worklet';
  const tolerance = {
    distance: 1 / pixelRatio,
    velocity: 1 / (0.05 * pixelRatio),
  };
  const outside =
    position.pixels < position.min || position.pixels > position.max;
  if (position.physics === 'bounce') {
    if (Math.abs(velocity) < tolerance.velocity && !outside) return null;
    if (position.pixels < position.min || position.pixels > position.max)
      return {
        kind: 'bouncing',
        springTime: -Infinity,
        friction: null,
        spring: spring(
          position.pixels,
          position.pixels < position.min ? position.min : position.max,
          velocity,
          tolerance,
        ),
      };
    const f = friction(position.pixels, velocity, tolerance);
    const finalX = position.pixels - velocity / Math.log(0.135);
    let springTime = Infinity,
      next: Spring | null = null;
    if (
      (velocity > 0 && finalX > position.max) ||
      (velocity < 0 && finalX < position.min)
    ) {
      const end = velocity > 0 ? position.max : position.min;
      springTime = timeAtX(f, end);
      next = spring(
        end,
        end,
        Math.min(frictionSample(f, springTime).velocity, 5000),
        tolerance,
      );
    }
    return { kind: 'bouncing', friction: f, springTime, spring: next };
  }
  if (outside)
    return spring(
      position.pixels,
      position.pixels < position.min ? position.min : position.max,
      Math.min(0, velocity),
      tolerance,
    );
  if (
    Math.abs(velocity) < tolerance.velocity ||
    (velocity > 0 && position.pixels >= position.max) ||
    (velocity < 0 && position.pixels <= position.min)
  )
    return null;
  const rate = Math.log(0.78) / Math.log(0.9);
  const physicalCoeff = 9.80665 * 39.37 * 160 * 0.84;
  const referenceVelocity = (0.015 * physicalCoeff) / 0.35;
  const duration =
    rate *
    0.35 *
    Math.pow(Math.abs(velocity) / referenceVelocity, 1 / (rate - 1));
  return {
    kind: 'clamping',
    position: position.pixels,
    velocity0: velocity,
    duration,
    distance: (velocity * duration) / rate,
  };
}

export function sampleSourceScroll(
  simulation: SourceScrollSimulation,
  time: number,
): SourceScrollSample {
  'worklet';
  if (simulation.kind === 'spring') return springSample(simulation, time);
  if (simulation.kind === 'friction') return frictionSample(simulation, time);
  if (simulation.kind === 'bouncing') {
    if (time > simulation.springTime)
      return springSample(
        simulation.spring!,
        time -
          (Number.isFinite(simulation.springTime) ? simulation.springTime : 0),
      );
    return frictionSample(simulation.friction!, time);
  }
  const t = clampTime(time / simulation.duration),
    rate = Math.log(0.78) / Math.log(0.9);
  return {
    x: simulation.position + simulation.distance * (1 - Math.pow(1 - t, rate)),
    velocity: simulation.velocity0 * Math.pow(1 - t, rate - 1),
    done: time >= simulation.duration,
  };
}

/** Position at infinity used by Flutter's timer-wheel snap calculation. */
export function sourceScrollDestination(simulation: SourceScrollSimulation) {
  if (simulation.kind === 'clamping')
    return simulation.position + simulation.distance;
  if (simulation.kind === 'spring') return simulation.end;
  if (simulation.kind === 'bouncing' && simulation.spring)
    return simulation.spring.end;
  const friction = simulation.kind === 'bouncing' ? simulation.friction! : simulation;
  return friction.position - friction.velocity0 / Math.log(0.135);
}
