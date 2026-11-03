import { DanmakuMotionClock } from '@/utils/danmaku-motion-clock';
import { DanmakuRuntime } from '@/utils/danmaku-runtime';
const options = {
  width: 400,
  rows: 3,
  duration: 10,
  rate: 1,
  followSpeed: false,
  massive: false,
};
function setup() {
  const engine = new DanmakuRuntime();
  engine.add(
    { time: 1, text: 'scroll', type: 1, source: 'BiliBili', color: '#ffffff' },
    options,
    () => 100,
  );
  return { engine, clock: new DanmakuMotionClock(engine, 0, true, options) };
}
test('pause boundary advances old playing state; resume excludes paused time', () => {
  const { engine, clock } = setup();
  clock.sync(50, false, options);
  expect(engine.items[0].progress).toBeCloseTo(0.005);
  clock.sync(1050, true, options);
  expect(engine.items[0].progress).toBeCloseTo(0.005);
  clock.sync(1100, true, options);
  expect(engine.items[0].progress).toBeCloseTo(0.01);
});
test('duration update integrates elapsed old speed before adopting new duration', () => {
  const { engine, clock } = setup();
  clock.sync(50, true, { ...options, duration: 5 });
  expect(engine.items[0].progress).toBeCloseTo(0.005);
  clock.sync(100, true, { ...options, duration: 5 });
  expect(engine.items[0].progress).toBeCloseTo(0.015);
});
test('glyph invalidation preserves current x and applies pinned redraw-family behavior', () => {
  const { engine } = setup();
  engine.advance(1000, true, options);
  const before = 400 - engine.items[0].progress * 500;
  engine.rebuildGlyphs(400, () => 200);
  const item = engine.items[0];
  expect(400 - item.progress * 600).toBeCloseTo(before);
  expect(item.useSystemFont).toBe(true);
  engine.add(
    { time: 1, text: 'new', type: 5, source: 'BiliBili', color: '#ffffff' },
    { ...options, useSystemFont: false },
    () => 100,
  );
  expect(engine.items[1].useSystemFont).toBe(false);
});
