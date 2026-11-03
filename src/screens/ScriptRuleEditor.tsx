import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PluginRule } from '@/collector/models/plugin-rule';
import { updateScriptSourceCode } from '@/collector/script/script-source';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { FormField, FormSection } from '@/components/RuleEditorFields';
import { FlutterText } from '@/components/FlutterText';
import { MaterialButton } from '@/components/MaterialUi';
import { ScreenHeader } from '@/components/ScreenHeader';
import { settingsBackIcon } from '@/components/AppIcon';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';

export function ScriptRuleEditor({ rule }: { rule: PluginRule }) {
  useThemeColors();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const pane = useSettingsPane(), safe = useSafeAreaInsets(), { fontScale } = useWindowDimensions();
  const [name, setName] = useState(rule.name), [code, setCode] = useState(rule.scriptSource?.code ?? '');
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const draft = () => {
    if (!name.trim()) throw Error('规则名称不能为空');
    return { ...rule, name, scriptSource:updateScriptSourceCode(rule.scriptSource, code) };
  };
  const test = () => {
    try { navigation.navigate('PluginTest', { rule:draft() }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const save = async () => {
    if (savingRef.current) return;
    try {
      const next = draft();
      savingRef.current = true; setSaving(true); setError('');
      await sourcePluginController.updatePlugins([next]);
      navigation.goBack();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { savingRef.current = false; setSaving(false); }
  };
  return <KeyboardAvoidingView style={{ flex:1, backgroundColor:colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScreenHeader backIcon={settingsBackIcon} title="规则编辑器" showBack onBack={() => navigation.goBack()} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{
      paddingLeft:16 + (pane ? 0 : safe.left), paddingRight:16 + (pane ? 0 : safe.right), paddingTop:12, paddingBottom:24,
    }}>
      <View style={{ width:'100%', maxWidth:900, alignSelf:'center', gap:16 }}>
        {error ? <FlutterText accessibilityRole="alert" style={{ color:colors.danger }}>{error}</FlutterText> : null}
        <FormSection title="JavaScript 规则" description="编辑规则名称和脚本内容，测试不会保存草稿。" icon="editNote">
          <FormField label="规则名称" value={name} onChangeText={setName} />
          <View style={{ height:16 }} />
          <FormField label="脚本内容" value={code} onChangeText={setCode} maxLines={16} />
        </FormSection>
      </View>
    </ScrollView>
    <View style={{ backgroundColor:colors.surface, paddingLeft:16 + (pane ? 0 : safe.left),
      paddingRight:16 + (pane ? 0 : safe.right), paddingTop:12, paddingBottom:12 + (pane ? 0 : safe.bottom) }}>
      <View style={{ width:'100%', maxWidth:900, alignSelf:'center', flexDirection:'row', gap:12 }}>
        <View style={{ flex:1 }}><MaterialButton label={14 * fontScale > 20 ? '测试' : '测试规则'} icon="scienceOutline" kind="tonal" onPress={test} disabled={saving} /></View>
        <View style={{ flex:1 }}><MaterialButton label={saving ? '保存中' : '保存'} icon="check" onPress={save} busy={saving} /></View>
      </View>
    </View>
  </KeyboardAvoidingView>;
}
