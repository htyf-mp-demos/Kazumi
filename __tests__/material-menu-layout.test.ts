import {
  materialMenuBounds,
  materialMenuBoundsAroundCapsule,
  materialMenuPosition,
  materialSubmenuPosition,
} from '@/components/material-menu-layout';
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
  expect(
    materialSubmenuPosition(
      { x: 258, y: 527, width: 144, height: 48 },
      144,
      304,
      { left: 0, top: 62, right: 402, bottom: 840 },
    ),
  ).toEqual({ left: 114, top: 519, growsUp: false });
});

test('intersects safe areas and explicit panel bounds in host-local coordinates', () => {
  expect(materialMenuBounds(
    { x: 20, y: 10, width: 820, height: 382 },
    { width: 874, height: 402 },
    { left: 59, top: 18, right: 59, bottom: 21 },
    8,
    { left: 0, top: 40, right: 860, bottom: 395 },
  )).toEqual({ left: 47, top: 38, right: 787, bottom: 363 });
});

test('places a submenu above or below its row when the first row alignment overflows', () => {
  const viewport = { left: 0, top: 50, right: 400, bottom: 350 };
  expect(materialSubmenuPosition({ x: 250, y: 250, width: 130, height: 48 }, 144, 144, viewport))
    .toEqual({ left: 106, top: 106, growsUp: false });
  expect(materialSubmenuPosition({ x: 20, y: 52, width: 144, height: 48 }, 144, 144, viewport))
    .toEqual({ left: 164, top: 100, growsUp: false });
});

test('keeps a horizontally squeezed submenu against the trailing safe edge', () => {
  expect(materialSubmenuPosition(
    { x: 80, y: 100, width: 80, height: 48 },
    144, 100, { left: 10, top: 50, right: 260, bottom: 350 },
  )).toEqual({ left: 116, top: 92, growsUp: false });
});

test('RTL aligns the main menu with the trigger right edge and opens submenus toward the left', () => {
  const anchor = { x: 190, y: 100, width: 80, height: 48 };
  expect(materialMenuPosition(anchor, 144, 100, bounds, true))
    .toEqual({ left: 126, top: 148, growsUp: false });
  expect(materialSubmenuPosition(anchor, 144, 100, bounds, true))
    .toEqual({ left: 46, top: 92, growsUp: false });
  expect(materialSubmenuPosition({ ...anchor, x: 20 }, 144, 100, bounds, true))
    .toEqual({ left: 100, top: 92, growsUp: false });
});

test('capsule clearance uses the actual directional menu rather than the trigger', () => {
  const viewport = { left: 0, top: 40, right: 402, bottom: 840 };
  const capsule = { left: -9, top: 70, right: 76, bottom: 112 };
  const anchor = { x: 85, y: 56, width: 48, height: 48 };
  const width = 144;
  const height = 160;
  const ltr = materialMenuPosition(anchor, width, height, viewport);
  const rtl = materialMenuPosition(anchor, width, height, viewport, true);
  expect(materialMenuBoundsAroundCapsule(viewport, capsule, ltr, width, height))
    .toBe(viewport);
  const safe = materialMenuBoundsAroundCapsule(viewport, capsule, rtl, width, height);
  expect(materialMenuPosition(anchor, width, height, safe, true))
    .toEqual({ left: 0, top: 120, growsUp: false });
});

test('uses the larger space above an intersecting capsule in a compact viewport', () => {
  const viewport = { left: 0, top: 12, right: 280, bottom: 210 };
  const capsule = { left: 191, top: 127, right: 281, bottom: 165 };
  const position = { left: 136, top: 80 };
  expect(materialMenuBoundsAroundCapsule(viewport, capsule, position, 144, 144))
    .toEqual({ ...viewport, bottom: 119 });
});
