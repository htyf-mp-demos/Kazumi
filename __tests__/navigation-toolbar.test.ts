import { layoutNavigationToolbarMiddle as layout } from '@/utils/navigation-toolbar';

// Expected coordinates follow the actual Source build's _ToolbarLayout, pinned
// in sdk-source-fingerprints.json; in particular its overlap test excludes spacing.
it('keeps the complete toolbar center with asymmetric actions until a real overlap', () => {
  expect(layout({ width: 402, leading: 56, trailing: 56, middle: 88 })).toEqual(
    { left: 157, width: 88 },
  );
  expect(
    layout({ width: 402, leading: 56, trailing: 170, middle: 50 }),
  ).toEqual({ left: 176, width: 50 });
});
it('clamps against capsule-displaced reset controls without falling back to left alignment', () => {
  expect(
    layout({ width: 402, leading: 56, trailing: 179, middle: 88 }),
  ).toEqual({ left: 119, width: 88 });
  expect(
    layout({ width: 402, leading: 56, trailing: 179, middle: 500 }),
  ).toEqual({ left: 72, width: 135 });
});
it('constrains and ellipsizes long titles, preserves leading clearance and mirrors RTL', () => {
  expect(layout({ width: 402, leading: 56, trailing: 0, middle: 500 })).toEqual(
    { left: 72, width: 314 },
  );
  expect(
    layout({ width: 402, leading: 56, trailing: 179, middle: 88, rtl: true }),
  ).toEqual({ left: 195, width: 88 });
  expect(
    layout({
      width: 700,
      leading: 0,
      trailing: 56,
      middle: 100,
      spacing: 24,
      centered: false,
    }),
  ).toEqual({ left: 24, width: 100 });
});
