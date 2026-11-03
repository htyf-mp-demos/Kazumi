import { createContext } from 'react';
import type { ThemePalette } from './colors';
import type { SourceThemeValue } from './source-theme-motion';
export const SourceThemeContext = createContext<{
  palette: ThemePalette;
  raw: SourceThemeValue;
} | null>(null);
