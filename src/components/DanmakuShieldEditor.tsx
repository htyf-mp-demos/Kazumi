import { showSourceMessage } from '@/services/source-toast';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { SettingsGroup } from '@/components/SettingsGroup';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { SourceState } from '@/components/SourceState';

import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
import { setSourceShieldRule } from '@/services/source-shield-repository';
import { sourceTrim } from '@/utils/source-string';

/** Source DanmakuShieldEditor uses an individual add/delete flow, no bulk save. */
export function DanmakuShieldEditor({
  canEdit,
}: { canEdit?: () => boolean } = {}) {
  useThemeColors();
  const settings = useSettingsStore(state => state.settings);
  const [input, setInput] = useState(''),
    [focused, setFocused] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const add = async () => {
    if (!live.current || (canEdit && !canEdit())) return;
    const rule = sourceTrim(input);
    if (!rule) return;
    if (rule.length > 64) {
      showSourceMessage('关键词过长');
      return;
    }
    try {
      const changed = await setSourceShieldRule(rule, false);
      if (!changed) {
        showSourceMessage('已存在该关键词');
        return;
      }
      if (live.current)
        setInput(current => (sourceTrim(current) === rule ? '' : current));
    } catch {
      showSourceMessage('屏蔽规则保存失败，请重试');
    }
  };
  return (
    <View style={{ gap: 24 }}>
      <View style={{ gap: 8 }}>
        <FlutterText
          variant="titleSmall"
          accessibilityRole="header"
          style={{
            color: colors.primary,
            fontWeight: '600',
            marginHorizontal: 16,
          }}
        >
          添加规则
        </FlutterText>
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 24,
            padding: 16,
          }}
        >
          <View
            style={{
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: 16,
              borderWidth: focused ? 2 : 1,
              borderColor: focused ? colors.primary : colors.outline,
            }}
          >
            <TextInput
              accessibilityLabel="关键词或 /正则表达式/"
              placeholder="关键词或 /正则表达式/"
              placeholderTextColor={colors.textSecondary}
              value={input}
              onChangeText={setInput}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={add}
              submitBehavior="submit"
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 54,
                paddingHorizontal: focused ? 15 : 16,
                paddingTop: 15,
                paddingBottom: 17,
                fontSize: 16,
                letterSpacing: 0.5,
                color: colors.text,
                fontFamily: settings.useSystemFont
                  ? undefined
                  : 'MI_Sans_Regular',
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="添加规则"
              onPress={add}
              style={({ pressed }) => ({
                width: 48,
                height: 48,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? colors.text + '14' : 'transparent',
              })}
            >
              <AppIcon name="add" size={24} />
            </Pressable>
          </View>
          <FlutterText
            variant="bodySmall"
            style={{ marginTop: 8, color: colors.textSecondary }}
          >
            包含关键词的弹幕会被隐藏。用 / / 包裹正则表达式。
          </FlutterText>
        </View>
      </View>
      {settings.danmakuShield.length ? (
        <SettingsGroup title={`已添加 · ${settings.danmakuShield.length}`}>
          {settings.danmakuShield.map(rule => (
            <ShieldRule
              key={rule}
              rule={rule}
              onDelete={async () => {
                if (!live.current || (canEdit && !canEdit())) return;
                try {
                  await setSourceShieldRule(rule, true);
                } catch {
                  showSourceMessage('屏蔽规则保存失败，请重试');
                }
              }}
            />
          ))}
        </SettingsGroup>
      ) : (
        <SourceState title="还没有屏蔽规则" icon="filterOff" compact />
      )}
    </View>
  );
}
function ShieldRule({
  rule,
  onDelete,
  edgeStyle,
}: {
  rule: string;
  onDelete: () => void;
  edgeStyle?: import('react-native').StyleProp<
    import('react-native').ViewStyle
  >;
}) {
  return (
    <View
      style={[
        {
          minHeight: rule.startsWith('/') && rule.endsWith('/') ? 72 : 56,
          paddingLeft: 16,
          paddingRight: 8,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          backgroundColor: colors.surface,
          overflow: 'hidden',
        },
        edgeStyle,
      ]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <FlutterText variant="bodyLarge">{rule}</FlutterText>
        {rule.startsWith('/') && rule.endsWith('/') ? (
          <FlutterText
            variant="bodyMedium"
            style={{ color: colors.textSecondary }}
          >
            正则表达式
          </FlutterText>
        ) : null}
      </View>
      <Pressable
        accessibilityLabel={`删除规则 ${rule}`}
        accessibilityRole="button"
        onPress={onDelete}
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <AppIcon name="close" size={20} />
      </Pressable>
    </View>
  );
}
