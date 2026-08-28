export const colors = {
  background: '#f5f7fb',
  surface: '#ffffff',
  surfaceElevated: '#ffffff',
  surfaceMuted: '#eef2f8',
  primary: '#356ae6',
  primaryPressed: '#2857c7',
  primarySoft: '#e8efff',
  onPrimary: '#ffffff',
  text: '#152033',
  textSecondary: '#5f6c80',
  textTertiary: '#8b96a8',
  border: '#dfe5ef',
  divider: '#e9edf4',
  cardOverlay: 'rgba(10,18,32,0.68)',
  scrim: 'rgba(10,18,32,0.42)',
  danger: '#c9364f',
  successBg: '#e8f5e9',
  warningBg: '#fff4e5',
  infoBg: '#e8f1ff',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  caption: 12,
  body: 15,
  title: 20,
  largeTitle: 30,
} as const;
