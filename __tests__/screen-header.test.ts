import { getCapsuleHeaderLayout } from '@/components/ScreenHeader';

describe('getCapsuleHeaderLayout', () => {
  it('keeps header actions to the left of the jssdk capsule', () => {
    expect(
      getCapsuleHeaderLayout(390, 47, {
        top: 54,
        bottom: 86,
        left: 278,
        right: 374,
        width: 96,
        height: 32,
      }),
    ).toEqual({
      paddingTop: 50,
      collisionMinHeight: 44,
      collisionPaddingRight: 108,
      collisionRightEdge: 266,
      fullWidthRightEdge: 374,
    });
  });

  it('uses the safe area when the host has no capsule layout', () => {
    expect(
      getCapsuleHeaderLayout(390, 47, {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        width: 0,
        height: 0,
      }),
    ).toEqual({
      paddingTop: 51,
      collisionMinHeight: 44,
      collisionPaddingRight: 0,
      collisionRightEdge: 374,
      fullWidthRightEdge: 374,
    });
  });

  it('normalizes physical-pixel capsule coordinates on a 3x iPhone', () => {
    expect(
      getCapsuleHeaderLayout(
        428,
        47,
        {
          top: 162,
          bottom: 258,
          left: 966,
          right: 1254,
          width: 288,
          height: 96,
        },
        3,
      ),
    ).toEqual({
      paddingTop: 50,
      collisionMinHeight: 44,
      collisionPaddingRight: 102,
      collisionRightEdge: 310,
      fullWidthRightEdge: 412,
    });
  });

  it('normalizes physical-pixel capsule coordinates on a 2x iPhone', () => {
    const layout = getCapsuleHeaderLayout(
      390,
      47,
      {
        top: 108,
        bottom: 172,
        left: 556,
        right: 748,
        width: 192,
        height: 64,
      },
      2,
    );
    expect(layout.collisionRightEdge).toBe(266);
    expect(layout.fullWidthRightEdge).toBe(374);
  });

  it('leaves room for two actions and truncates a long title before the capsule', () => {
    const layout = getCapsuleHeaderLayout(428, 47, {
      top: 54,
      bottom: 86,
      left: 322,
      right: 418,
      width: 96,
      height: 32,
    });
    const twoActionWidth = 44 * 2 + 8;
    const titleBudget = layout.collisionRightEdge - 16 - twoActionWidth;

    expect(layout.collisionRightEdge).toBe(310);
    expect(layout.collisionRightEdge).toBeLessThan(322);
    expect(titleBudget).toBeGreaterThan(0);
    expect(layout.fullWidthRightEdge).toBe(412);
  });
});
