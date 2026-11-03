import { settingsBackIcon } from '@/components/AppIcon';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PluginCatalog } from '@/components/PluginCatalog';
import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
export function PluginShopScreen() {
  useThemeColors();
  const pane = useSettingsPane();
  const nav = useNavigation(),
    insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingBottom: pane ? 0 : insets.bottom,
      }}
    >
      <ScreenHeader
        backIcon={settingsBackIcon}
        title="规则仓库"
        showBack
        onBack={() => nav.goBack()}
      />
      <ScrollView
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: '100%',
          maxWidth: 1000,
          alignSelf: 'center',
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 24,
        }}
      >
        <PluginCatalog />
      </ScrollView>
    </View>
  );
}
