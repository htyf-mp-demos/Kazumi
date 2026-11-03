import { useEffect, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import {
  useNavigation,
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native';
import { SourceRuleInputField } from '@/components/SourceRuleInputField';
import { FlutterText as Text } from '@/components/FlutterText';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { useSourceDialogRoute } from '@/components/SourceDialogRouteContext';
import { parseRuleInput } from '@/services/rules';
import { downloadDrpyRule, drpyRuleUrl, ScriptRuleHtmlResponseError } from '@/services/script-rule-import';
import { ruleImportMessage } from '@/services/source-plugin-import-actions';
import { showSourceMessage } from '@/services/source-toast';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { sourceTrim } from '@/utils/source-string';
import { colors, useThemeColors } from '@/theme/colors';

/** Mounted only for the Source import dialog's lifetime, independent of its page. */
export function RuleImportDialog({
  initialValue,
  onDismiss,
}: {
  initialValue: string;
  onDismiss: () => void;
}) {
  const route = useSourceDialogRoute();
  return route ? (
    <RuleImportSurface initialValue={initialValue} onDismiss={onDismiss} />
  ) : (
    <PageOwnedRuleImport initialValue={initialValue} onDismiss={onDismiss} />
  );
}
function PageOwnedRuleImport(props: {
  initialValue: string;
  onDismiss: () => void;
}) {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  return <RuleImportSurface {...props} navigation={navigation} />;
}
function RuleImportSurface({
  initialValue,
  onDismiss,
  navigation,
}: {
  initialValue: string;
  onDismiss: () => void;
  navigation?: NavigationProp<ParamListBase>;
}) {
  useThemeColors();
  const [text, setText] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false),
    mounted = useRef(true),
    download = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    const remove = navigation?.addListener('beforeRemove', event => {
      if (running.current) event.preventDefault();
    });
    return () => {
      mounted.current = false;
      download.current?.abort();
      remove?.();
    };
  }, [navigation]);
  const dismiss = () => {
    if (!running.current) {
      Keyboard.dismiss();
      onDismiss();
    }
  };
  const importRules = async () => {
    if (running.current) return;
    const scriptUrl = drpyRuleUrl(text);
    const parsed = scriptUrl ? null : parseRuleInput(text);
    if (parsed && !parsed.rules.length) {
      setError(parsed.failures[0] ?? '没有识别到规则，请粘贴规则链接或 JSON。');
      return;
    }
    running.current = true;
    setSaving(true);
    setError(null);
    let result = parsed;
    if (scriptUrl) {
      const controller = new AbortController();
      download.current = controller;
      try {
        result = { rules:[await downloadDrpyRule(scriptUrl, controller.signal)], duplicates:0, failures:[] };
      } catch (error) {
        if (mounted.current) {
          running.current = false;
          setSaving(false);
          setError(error instanceof ScriptRuleHtmlResponseError ? error.message : '规则下载失败或内容无效，请检查链接后重试。');
        }
        return;
      } finally {
        if (download.current === controller) download.current = null;
      }
      if (!mounted.current) return;
    }
    try {
      await sourcePluginController.updatePlugins(result!.rules);
      if (!mounted.current) return;
      onDismiss();
      showSourceMessage(ruleImportMessage(result!));
    } catch {
      if (mounted.current) {
        running.current = false;
        setSaving(false);
        setError('保存失败，内容已保留，请重试。');
      }
    }
  };
  return (
    <SourceRuleDialog
      visible
      title="导入规则"
      icon="pasteGoRounded"
      onClose={dismiss}
      maskDismiss={false}
      actions={[
        { kind: 'text', label: '取消', disabled: saving, onPress: dismiss },
        {
          icon: 'download',
          label: saving ? '正在导入' : '导入规则',
          busy: saving,
          disabled: saving || !sourceTrim(text),
          onPress: () => void importRules(),
        },
      ]}
    >
      <Text variant="bodyMedium" style={{ color: colors.text }}>
        支持多条 kazumi:// 链接、单条 JSON、JSON 数组或 JavaScript 规则文件链接。同名规则会被替换。
      </Text>
      <View style={{ height: 20 }} />
      <SourceRuleInputField
        value={text}
        onChange={value => {
          setText(value);
          setError(null);
        }}
        errorText={error}
        enabled={!saving}
      />
    </SourceRuleDialog>
  );
}
