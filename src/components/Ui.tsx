import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import type { PropsWithChildren, ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { settingsBackIcon, type AppIconName } from '@/components/AppIcon';
import { colors } from '@/theme/colors';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
/** 可滚动的通用详情页面，保留底部安全区与大字体空间。 */
export function Page({
  title,
  children,
  back = true,
  right,
  overlay,
  contentStyle,
  onBack,
  backIcon,
  backLabel,
  settingsPane,
  embedded,
  centerTitle,
  actionInset,
  flatHeader = false,
}: PropsWithChildren<{
  title: string;
  back?: boolean;
  right?: ReactNode;
  overlay?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  onBack?: () => void;
  backIcon?: AppIconName;
  backLabel?: string;
  settingsPane?: boolean;
  embedded?: boolean;
  centerTitle?: boolean;
  actionInset?: number;
  flatHeader?: boolean;
}>) {
  useThemeColors();
  const nav = useNavigation();
  const pane = useSettingsPane();
  embedded = embedded || pane?.embedded;
  const insets = useSafeAreaInsets();
  const [scrolledUnder, setScrolledUnder] = useState(false);
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingBottom: !embedded && !pane ? insets.bottom : 0,
      }}
    >
      <ScreenHeader
        title={title}
        showBack={back}
        large={!back && !embedded}
        onBack={onBack ?? (() => nav.goBack())}
        backIcon={backIcon ?? (settingsPane ? settingsBackIcon : undefined)}
        backLabel={backLabel}
        forceBack={!!onBack}
        includeSafeArea={!embedded}
        toolbarHeight={embedded ? 64 : undefined}
        titleSize={embedded ? 24 : undefined}
        centerTitle={centerTitle}
        actionInset={actionInset}
        right={right}
        scrolledUnder={!!settingsPane && !flatHeader && scrolledUnder}
      />
      <ScrollView
        onScroll={
          settingsPane
            ? event => setScrolledUnder(event.nativeEvent.contentOffset.y > 0)
            : undefined
        }
        scrollEventThrottle={16}
        style={{
          marginLeft: pane ? 0 : insets.left,
          marginRight: pane ? 0 : insets.right,
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          {
            padding: 16,
            paddingBottom: 32,
            gap: 24,
            width: '100%',
            maxWidth: settingsPane ? 1000 : 1120,
            alignSelf: 'center',
          },
          contentStyle,
        ]}
      >
        {children}
      </ScrollView>
      {overlay}
    </View>
  );
}
/** 纵向内容区，标题与语义化正文跟随主题。 */
export function Section({
  title,
  children,
}: PropsWithChildren<{
  title: string;
}>) {
  useThemeColors();
  return (
    <View style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{
          color: colors.primary,
          fontWeight: '600',
          fontSize: 14,
          marginLeft: 16,
        }}
      >
        {title}
      </Text>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 24,
          padding: 16,
          gap: 12,
        }}
      >
        {children}
      </View>
    </View>
  );
}
export function Body({ children }: PropsWithChildren) {
  useThemeColors();
  return (
    <Text
      selectable
      style={{ color: colors.textSecondary, fontSize: 15, lineHeight: 23 }}
    >
      {children}
    </Text>
  );
}
/** 44pt 最小操作区域；异步任务期间禁用避免重复提交。 */
export function Action({
  label,
  onPress,
  disabled,
  busy,
  danger,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
}) {
  useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: danger ? colors.danger : colors.primarySoft,
        opacity: disabled || busy ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <Text
          style={{
            color: danger ? colors.onPrimary : colors.onPrimaryContainer,
            fontWeight: '600',
            textAlign: 'center',
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
/** 表单字段始终有可见标签，密码允许粘贴。 */
export function Field({
  label,
  value,
  onChange,
  secret,
  multiline,
  numeric,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secret?: boolean;
  multiline?: boolean;
  numeric?: boolean;
  placeholder?: string;
}) {
  useThemeColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secret}
        multiline={multiline}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={numeric ? 'numeric' : 'default'}
        style={{
          minHeight: multiline ? 100 : 48,
          backgroundColor: colors.surfaceMuted,
          color: colors.text,
          borderRadius: 10,
          padding: 12,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
    </View>
  );
}
export function Toggle({
  label,
  value,
  onChange,
  description,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  description?: string;
}) {
  useThemeColors();
  return (
    <View
      style={{
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 16 }}>{label}</Text>
        {description ? <Body>{description}</Body> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary }}
      />
    </View>
  );
}
/** 单选集合可换行，不以缩小文字挤压触摸目标。 */
export function Choices<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: {
    label: string;
    value: T;
  }[];
  onChange: (v: T) => void;
}) {
  useThemeColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(o => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === o.value }}
          onPress={() => onChange(o.value)}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            borderRadius: 22,
            paddingHorizontal: 16,
            backgroundColor:
              value === o.value ? colors.primarySoft : colors.surfaceMuted,
          }}
        >
          <Text
            style={{
              color:
                value === o.value ? colors.onPrimaryContainer : colors.text,
            }}
          >
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
