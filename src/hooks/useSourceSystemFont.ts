import { useContext } from 'react';
import { SourceThemeContext } from '@/theme/source-theme-context';
import { useSettingsStore } from '@/stores/settings-store';

/** Family for explicit Source ThemeData.textTheme styles. Material's implicit
 * text owners and the player's cached Danmaku family have separate timelines. */
export function useSourceSystemFont() {
  const inherited = useContext(SourceThemeContext);
  const setting = useSettingsStore(s =>
    inherited ? false : s.settings.useSystemFont,
  );
  return inherited?.raw.fontToken ?? setting;
}
