import { useColorScheme } from 'react-native';
import { useSettingsStore } from '@/stores/settings-store';
/** Flutter text fields derive the keyboard brightness from their app theme. */
export function useKeyboardAppearance(): 'dark' | 'light' {
  const mode = useSettingsStore(s => s.settings.themeMode),
    system = useColorScheme();
  return mode === 'dark' || (mode === 'system' && system === 'dark')
    ? 'dark'
    : 'light';
}
