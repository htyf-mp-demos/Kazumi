import { getCapsuleHeaderLayout } from '@/components/ScreenHeader';
const capsule = {
  top: 54,
  bottom: 86,
  left: 278,
  right: 374,
  width: 96,
  height: 32,
};
describe('local capsule avoidance', () => {
  it('preserves local clearance when Source edge actions remove the outer inset', () => {
    const rect = {
      left: 287,
      right: 385,
      top: 70,
      bottom: 112,
      width: 98,
      height: 42,
    };
    const edge = getCapsuleHeaderLayout(402, 58, rect, 1, 56, 0);
    const inset = getCapsuleHeaderLayout(402, 58, rect, 1, 56, 16);
    expect(edge.collisionRightEdge).toBe(279);
    expect(inset.collisionRightEdge).toBe(279);
    expect(edge.fullWidthRightEdge).toBe(402);
    expect(edge.collisionPaddingRight - inset.collisionPaddingRight).toBe(16);
  });
  it('constrains only the colliding header row', () => {
    const layout = getCapsuleHeaderLayout(390, 47, capsule);
    expect(layout.paddingTop).toBe(51);
    expect(layout.collisionRightEdge).toBe(270);
    expect(layout.fullWidthRightEdge).toBe(374);
    expect(layout.collisionMinHeight).toBe(44);
  });
  it.each([1, 2, 3])(
    'keeps SDK logical points unchanged on %ix displays',
    scale => {
      expect(getCapsuleHeaderLayout(390, 47, capsule, scale)).toEqual(
        getCapsuleHeaderLayout(390, 47, capsule, 1),
      );
    },
  );
  it('accepts SDK rectangles with optional non-geometric metadata', () => {
    const rect = {
      ...capsule,
      windowWidth: undefined,
      orientation: 'portrait',
    };
    expect(getCapsuleHeaderLayout(390, 47, rect).collisionRightEdge).toBe(270);
  });
  it.each([
    null,
    undefined,
    { ...capsule, width: 0 },
    { ...capsule, left: NaN },
    { ...capsule, right: 1200 },
  ])('uses safe area for unavailable/invalid capsule', rect => {
    const l = getCapsuleHeaderLayout(390, 47, rect);
    expect(l.paddingTop).toBe(51);
    expect(l.collisionPaddingRight).toBe(0);
  });
  it('leaves non-overlapping UI below the capsule full width', () => {
    expect(
      getCapsuleHeaderLayout(390, 150, capsule).collisionPaddingRight,
    ).toBe(0);
  });
  it('recalculates for orientation and wider fonts without shrinking the page', () => {
    const rotated = getCapsuleHeaderLayout(844, 0, {
      ...capsule,
      left: 732,
      right: 828,
      top: 4,
      bottom: 36,
    });
    expect(rotated.collisionRightEdge).toBe(724);
    expect(rotated.fullWidthRightEdge).toBe(828);
    const twoActions = 88 + 8,
      back = 44,
      title =
        getCapsuleHeaderLayout(390, 47, capsule).collisionRightEdge -
        16 -
        back -
        twoActions -
        16;
    expect(title).toBeGreaterThan(0);
  });
  it('does not invent a full-width exclusion strip', () => {
    const l = getCapsuleHeaderLayout(390, 47, {
      ...capsule,
      top: 200,
      bottom: 232,
    });
    expect(l.collisionPaddingRight).toBe(0);
    expect(l.paddingTop).toBe(51);
  });
});
