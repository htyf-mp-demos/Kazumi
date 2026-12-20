import { playerHudTop } from '@/components/PlayerHudLayer';

const frame = { x: 0, y: 62, width: 402, height: 226 };
const right = { left: 286, right: 392, top: 68, bottom: 100 };

test('only overlapping portrait HUDs move beneath the host capsule', () => {
  expect(playerHudTop(frame, 248, 50, right)).toBe(47);
  expect(playerHudTop(frame, 200, 50, right)).toBe(47);
  expect(playerHudTop(frame, 94, 32, right)).toBe(25);
  expect(playerHudTop(frame, 248, 50, null)).toBe(25);
});

test('uses physical edges and local player coordinates after rotation', () => {
  expect(playerHudTop(frame, 248, 50, { ...right, left: 10, right: 116 })).toBe(47);
  expect(playerHudTop({ ...frame, y: 120 }, 248, 50, right)).toBe(25);
  expect(playerHudTop({ x: 0, y: 0, width: 874, height: 402 }, 248, 50,
    { left: 760, right: 864, top: 10, bottom: 42 })).toBe(25);
  expect(playerHudTop({ ...frame, height: 92 }, 248, 50, right)).toBe(42);
});
