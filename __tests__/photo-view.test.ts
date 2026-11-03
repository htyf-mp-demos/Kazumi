import {
  clampPhotoPosition,
  nextPhotoScale,
  photoBounds,
  photoFling,
  updatePhotoGesture,
} from '@/utils/photo-view';

it('uses contained minimum and covered*3 maximum, including portrait and landscape artwork', () => {
  expect(
    photoBounds({ width: 400, height: 800 }, { width: 200, height: 400 }),
  ).toMatchObject({ min: 2, max: 6 });
  expect(
    photoBounds({ width: 400, height: 800 }, { width: 1600, height: 400 }),
  ).toMatchObject({ min: 0.25, max: 6 });
});
it('skips equal double-tap scales and resets user zoom before starting another cycle', () => {
  const view = { width: 400, height: 800 },
    image = { width: 400, height: 400 };
  expect(nextPhotoScale('initial', view, image)).toEqual({
    state: 'covering',
    scale: 2,
  });
  expect(nextPhotoScale('covering', view, image)).toEqual({
    state: 'original',
    scale: 1,
  });
  expect(nextPhotoScale('original', view, image)).toEqual({
    state: 'covering',
    scale: 2,
  });
  expect(nextPhotoScale('zoomed', view, image)).toEqual({
    state: 'initial',
    scale: 1,
  });
});
it('centers a fitting axis and clamps panning/scale deltas exactly to the image edges', () => {
  const view = { width: 400, height: 800 },
    image = { width: 400, height: 400 };
  expect(clampPhotoPosition({ scale: 1, x: 50, y: 500 }, view, image)).toEqual({
    scale: 1,
    x: 0,
    y: 0,
  });
  expect(
    updatePhotoGesture(
      { scale: 1, x: 0, y: 0 },
      2,
      { x: 500, y: 500 },
      view,
      image,
    ),
  ).toEqual({ scale: 2, x: 200, y: 0 });
  expect(
    clampPhotoPosition({ scale: 3, x: -1000, y: 1000 }, view, image),
  ).toEqual({ scale: 3, x: -400, y: 200 });
});

it('uses normalized Flutter fling progress, matching numerical spring integration for normal and reduced motion', () => {
  for (const reduced of [false, true]) {
    const fling = photoFling(reduced),
      dt = 0.000001;
    let position = 0,
      velocity = reduced ? 80 : 0.4;
    const seconds = reduced ? 0.01 : 0.1;
    // Independent semi-implicit ODE integration, rather than the closed-form easing.
    for (let t = 0; t < seconds; t += dt) {
      velocity +=
        (500 * (1.01 - position) - 2 * Math.sqrt(500) * velocity) * dt;
      position += velocity * dt;
    }
    expect(fling.easing((seconds * 1000) / fling.duration)).toBeCloseTo(
      position,
      4,
    );
    expect(fling.easing(0)).toBe(0);
    expect(fling.easing(1)).toBe(1);
    expect(fling.duration).toBeGreaterThan(0);
    expect(fling.duration).toBeLessThan(reduced ? 30 : 400);
  }
});
