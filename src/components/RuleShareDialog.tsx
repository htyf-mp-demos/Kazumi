import { useEffect, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import type { PluginRule } from '@/collector';
import { FlutterText as Text } from '@/components/FlutterText';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { serializeRuleShare, sourceRuleShareJson } from '@/services/source-rule-import';
import { showSourceMessage } from '@/services/source-toast';
import { colors, useThemeColors } from '@/theme/colors';

export function RuleShareDialog({
  rule,
  onDismiss,
}: {
  rule: PluginRule;
  onDismiss: () => void;
}) {
  useThemeColors();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const link = serializeRuleShare(sourceRuleShareJson(rule));
  const copy = async () => {
    try {
      await Clipboard.setString(link);
      if (!mounted.current) return;
      onDismiss();
      showSourceMessage('规则链接已复制');
    } catch {
      if (mounted.current) showSourceMessage('复制失败，请重试');
    }
  };
  return (
    <SourceRuleDialog
      visible
      title="分享规则"
      icon="share"
      onClose={onDismiss}
      actions={[
        { kind: 'text', label: '关闭', onPress: onDismiss },
        { icon: 'copyRounded', label: '复制链接', onPress: () => void copy() },
      ]}
    >
      <Text variant="titleLarge" style={{ color: colors.text }}>
        {rule.name}
      </Text>
      <Text variant="bodyMedium" style={{ marginTop: 8, color: colors.text }}>
        复制规则链接，对方可在「添加规则」中从剪贴板导入。
      </Text>
      {rule.scriptSource?.localBundle ? <Text variant="bodyMedium" style={{ marginTop: 8, color: colors.text }}>
        链接包含导入文件夹中的全部文件，请确认其中没有不想分享的内容。
      </Text> : null}
      <View
        style={{
          marginTop: 20,
          padding: 16,
          borderRadius: 16,
          backgroundColor: colors.surface,
          maxHeight: 180,
        }}
      >
        <ScrollView>
          <Text
            variant="bodySmall"
            selectable
            style={{ fontFamily: 'monospace', color: colors.text }}
          >
            {rule.scriptSource?.localBundle && link.length > 4096 ? `${link.slice(0, 4096)}…` : link}
          </Text>
        </ScrollView>
      </View>
    </SourceRuleDialog>
  );
}
