import { useColorScheme } from 'react-native';
import { useContext } from 'react';
import { SourceThemeContext } from './source-theme-context';
import {
  argbFromHex,
  Hct,
  SchemeTonalSpot,
  hexFromArgb,
} from '@material/material-color-utilities';
import { useSettingsStore } from '@/stores/settings-store';

/** 对齐 Flutter ThemeData(useMaterial3: true, colorSchemeSeed: Colors.green)。 */
export function materialPalette(seed: string, dark: boolean, oled = false) {
  const scheme = new SchemeTonalSpot(
    Hct.fromInt(argbFromHex(/^#[0-9a-f]{6}$/i.test(seed) ? seed : '#4caf50')),
    dark,
    0,
  );
  return {
    background: dark && oled ? '#000000' : hexFromArgb(scheme.surface),
    surface: hexFromArgb(scheme.surfaceContainerLow),
    surfaceLowest: hexFromArgb(scheme.surfaceContainerLowest),
    surfaceContainer: hexFromArgb(scheme.surfaceContainer),
    surfaceElevated: hexFromArgb(scheme.surfaceContainerHigh),
    surfaceMuted: hexFromArgb(scheme.surfaceContainerHigh),
    surfaceHighest: hexFromArgb(scheme.surfaceContainerHighest),
    primary: hexFromArgb(scheme.primary),
    secondary: hexFromArgb(scheme.secondary),
    primaryPressed: hexFromArgb(scheme.primaryContainer),
    primarySoft: hexFromArgb(scheme.primaryContainer),
    onPrimary: dark && oled ? '#000000' : hexFromArgb(scheme.onPrimary),
    onSecondary: dark && oled ? '#000000' : hexFromArgb(scheme.onSecondary),
    onPrimaryContainer: hexFromArgb(scheme.onPrimaryContainer),
    secondaryContainer: hexFromArgb(scheme.secondaryContainer),
    onSecondaryContainer: hexFromArgb(scheme.onSecondaryContainer),
    tertiary: hexFromArgb(scheme.tertiary),
    onTertiary: hexFromArgb(scheme.onTertiary),
    tertiaryContainer: hexFromArgb(scheme.tertiaryContainer),
    onTertiaryContainer: hexFromArgb(scheme.onTertiaryContainer),
    text: dark && oled ? '#ffffff' : hexFromArgb(scheme.onSurface),
    textSecondary: hexFromArgb(scheme.onSurfaceVariant),
    textTertiary: hexFromArgb(scheme.onSurfaceVariant),
    border: hexFromArgb(scheme.outlineVariant),
    outline: hexFromArgb(scheme.outline),
    divider: hexFromArgb(scheme.outlineVariant),
    cardOverlay: 'rgba(0,0,0,0.68)',
    scrim: 'rgba(0,0,0,0.42)',
    scrollbarThumb: dark ? '#ffffff80' : '#00000059',
    danger: hexFromArgb(scheme.error),
    onError: hexFromArgb(scheme.onError),
    errorContainer: hexFromArgb(scheme.errorContainer),
    onErrorContainer: hexFromArgb(scheme.onErrorContainer),
    inverseSurface: hexFromArgb(scheme.inverseSurface),
    inverseOnSurface: hexFromArgb(scheme.inverseOnSurface),
    inversePrimary: hexFromArgb(scheme.inversePrimary),
    successBg: hexFromArgb(scheme.primaryContainer),
    warningBg: hexFromArgb(scheme.tertiaryContainer),
    infoBg: hexFromArgb(scheme.secondaryContainer),
  };
}
export type ThemePalette = ReturnType<typeof materialPalette>;
export let colors = materialPalette('#4caf50', false);
let paletteKey = '';
/** 每个视觉组件订阅主题，样式在渲染期间重建，避免模块级 StyleSheet 锁死浅色。 */
export function useThemeColors() {
  const inherited = useContext(SourceThemeContext);
  // An inherited theme is the evaluated frame, not its settings target. Direct
  // settings notifications must not rebuild descendants before Theme updates.
  const settings = useSettingsStore(s => (inherited ? null : s.settings));
  const system = useColorScheme();
  if (inherited) {
    // Legacy consumers read the exported binding immediately after this hook.
    // Return the same context palette so direct consumers share the root frame.
    colors = inherited.palette;
    paletteKey = '';
    return colors;
  }
  const fallback = settings!;
  const dark =
    fallback.themeMode === 'dark' ||
    (fallback.themeMode === 'system' && system === 'dark');
  const key = `${fallback.themeColor}:${dark}:${fallback.oledEnhance}`;
  if (key !== paletteKey) {
    colors = materialPalette(fallback.themeColor, dark, fallback.oledEnhance);
    paletteKey = key;
  }
  return colors;
}
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
export const radii = { sm: 8, md: 12, lg: 24, pill: 999 } as const;
export const typography = {
  caption: 12,
  body: 16,
  title: 22,
  largeTitle: 28,
} as const;
