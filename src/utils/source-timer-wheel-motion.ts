import {
  sourceScrollDestination,
  sourceScrollSimulation,
} from './source-scroll-simulation';

/** Flutter's vertical recognizer qualifies a fling before handing it to physics. */
export function sourceTimerFlingVelocity(
  translation: number,
  velocity: number,
  physics: 'bounce' | 'clamp',
) {
  const minimum = physics === 'bounce' ? 100 : 50;
  if (!Number.isFinite(velocity) || Math.abs(velocity) <= minimum ||
      Math.abs(translation) <= 18) return 0;
  return Math.max(-8000, Math.min(8000, -velocity));
}

/** ScrollFieldPhysics uses native-platform Flutter projection, then lands on
 * a 52 pt row using friction through the target or a critically damped spring. */
export function sourceTimerWheelMotion(
  offset: number,
  velocity: number,
  max: number,
  pixelsPerPoint: number,
  physics: 'bounce' | 'clamp',
) {
  const minVelocity = 20 / pixelsPerPoint;
  const snap = (y: number) => Math.max(0, Math.min(max, Math.round(y / 52) * 52));
  const natural = sourceScrollSimulation(
    { pixels: offset, min: 0, max, viewport: 120, physics },
    velocity,
    pixelsPerPoint,
  );
  const target = snap(natural ? sourceScrollDestination(natural) : offset);
  const distance = offset - target;
  if (target !== snap(offset) && Math.abs(velocity) > minVelocity) {
    const endVelocity = Math.sign(velocity) * minVelocity;
    const decay = (velocity - endVelocity) / distance;
    const duration = Math.log(endVelocity / velocity) / decay;
    return {
      target,
      sample(time: number) {
        return time >= duration
          ? { offset: target, done: true }
          : { offset: offset + velocity * Math.expm1(decay * time) / decay, done: false };
      },
    };
  }
  return {
    target,
    sample(time: number) {
      const slope = velocity + 20 * distance;
      const envelope = Math.exp(-20 * time);
      const displacement = (distance + slope * time) * envelope;
      const speed = slope * envelope - 20 * displacement;
      const done = Math.abs(displacement) < 1 / pixelsPerPoint && Math.abs(speed) < minVelocity;
      return { offset: done ? target : target + displacement, done };
    },
  };
}
