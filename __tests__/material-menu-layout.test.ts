import { materialMenuPosition } from '@/components/material-menu-layout';
const bounds = { left: 8, top: 70, right: 394, bottom: 832 };
test('source runtime menu starts below the title at its leading edge', () => {
  expect(
    materialMenuPosition(
      { x: 16, y: 100, width: 144, height: 44 },
      144,
      350,
      bounds,
    ),
  ).toEqual({ left: 16, top: 144, growsUp: false });
});
test('a trailing top-level action menu clamps to the safe right edge', () => {
  expect(
    materialMenuPosition(
      { x: 310, y: 400, width: 48, height: 48 },
      192,
      350,
      bounds,
    ),
  ).toEqual({ left: 202, top: 448, growsUp: false });
});
test('a bottom action menu opens upward with its attachment fixed to the action top', () => {
  expect(
    materialMenuPosition(
      { x: 310, y: 750, width: 48, height: 48 },
      192,
      350,
      bounds,
    ),
  ).toEqual({ left: 202, top: 400, growsUp: true });
});
test('short local panel bounds constrain the popup on both axes', () => {
  expect(
    materialMenuPosition({ x: 225, y: 280, width: 48, height: 48 }, 192, 250, {
      left: 8,
      top: 8,
      right: 292,
      bottom: 350,
    }),
  ).toEqual({ left: 100, top: 30, growsUp: true });
});

test('source iOS menu scrollbar matches captured safe-padding offset and thumb length', () => {
  const { cupertinoMenuScrollbar } =
    require('../src/components/material-menu-layout') as typeof import('../src/components/material-menu-layout');
  const thumb = cupertinoMenuScrollbar(334, 768, 0, 62, 34);
  expect(thumb.top).toBe(73);
  expect(thumb.height).toBeCloseTo(100.895833, 5);
});

it('places the Source history submenu to the left and aligns its first row with the trigger', () => {
  const {
    materialSubmenuPosition,
  } = require('@/components/material-menu-layout');
  expect(
    materialSubmenuPosition(
      { x: 258, y: 527, width: 144, height: 48 },
      144,
      304,
      { left: 0, top: 62, right: 402, bottom: 840 },
    ),
  ).toEqual({ left: 114, top: 519, growsUp: false });
});
