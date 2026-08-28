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
      toolbarMinHeight: 44,
      toolbarPaddingRight: 108,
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
      toolbarMinHeight: 44,
      toolbarPaddingRight: 0,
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
      toolbarMinHeight: 44,
      toolbarPaddingRight: 102,
    });
  });
});
