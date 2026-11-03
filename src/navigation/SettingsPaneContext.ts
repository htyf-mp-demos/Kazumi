import { createContext, useContext } from 'react';

/** Mirrors Flutter SettingsPaneScope; the shell owns the body's safe area. */
export const SettingsPaneContext = createContext<{
  embedded: boolean;
  secondary: boolean;
  onBack: () => void;
  bounds: { x: number; y: number; width: number; height: number };
} | null>(null);

export function useSettingsPane() {
  return useContext(SettingsPaneContext);
}
