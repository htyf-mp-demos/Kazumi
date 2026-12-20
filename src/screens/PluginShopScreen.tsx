import { useState } from 'react';
import { AppIcon, settingsBackIcon } from '@/components/AppIcon';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PluginCatalog } from '@/components/PluginCatalog';
import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { FlutterText } from '@/components/FlutterText';
import { useSettingsStore } from '@/stores/settings-store';
import { setRuleRepository } from '@/stores/plugin-catalog-store';
import { showSourceMessage } from '@/services/source-toast';
import { OFFICIAL_RULES_ROOT } from '@/collector/plugins/rules-repository-config';

/** Rule catalog with the source repository selector and default restore flow. */
export function PluginShopScreen() {
  const palette = useThemeColors();
  const repository = useSettingsStore(state => state.settings.ruleRepositoryUrl);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState('');
  const close = () => {
    setDraft(null);
    setError('');
  };
  const save = () => {
    if (draft === null) return;
    try {
      const changed = setRuleRepository(draft);
      close();
      if (changed) showSourceMessage(
        useSettingsStore.getState().settings.ruleRepositoryUrl
          ? '已切换规则仓库' : '已恢复默认规则仓库',
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '保存失败，请重试。');
    }
  };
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
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="规则仓库地址"
            onPress={() => setDraft(repository ?? '')}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppIcon name="linkRounded" size={24} />
          </Pressable>
        }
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
        <PluginCatalog key={repository} />
      </ScrollView>
      {draft !== null && (
        <SourceRuleDialog
          title="规则仓库地址"
          icon="linkRounded"
          onClose={close}
          actions={[
            { label: '取消', onPress: close },
            { label: '保存', kind: 'filled', onPress: save },
          ]}
        >
          <FlutterText variant="bodyMedium">
            仅添加信任的仓库，第三方规则可以访问任意网站并执行脚本。
          </FlutterText>
          <FlutterText variant="bodySmall" style={{ marginTop: 20 }}>仓库地址</FlutterText>
          <TextInput
            autoFocus
            accessibilityLabel="仓库地址"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder={OFFICIAL_RULES_ROOT}
            placeholderTextColor={palette.textSecondary}
            returnKeyType="done"
            value={draft}
            onChangeText={value => { setDraft(value); setError(''); }}
            onSubmitEditing={save}
            style={{
              minHeight: 56, paddingHorizontal: 12, color: palette.text,
              borderRadius: 12, borderWidth: 1,
              borderColor: error ? palette.danger : palette.outline,
            }}
          />
          <FlutterText
            accessibilityLiveRegion="polite"
            variant="bodySmall"
            style={{ color: error ? palette.danger : palette.textSecondary }}
          >
            {error || '填写 index.json 所在目录，留空使用默认仓库'}
          </FlutterText>
        </SourceRuleDialog>
      )}
    </View>
  );
}
