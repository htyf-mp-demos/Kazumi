import { FlutterLabel } from '@/components/FlutterLabel';
import { FlutterLoadingIndicator as ActivityIndicator } from '@/components/FlutterLoadingIndicator';
import {
  useEffect,
  useRef,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { colors, useThemeColors } from '@/theme/colors';
import { showSourceToast } from '@/services/source-toast';

export function MaterialButton({
  label,
  icon,
  onPress,
  kind = 'filled',
  busy,
  disabled,
  danger,
  iconSize = 18,
  minimumHeight = 48,
  foregroundColor,
}: {
  label: string;
  icon?: AppIconName;
  onPress: () => void;
  kind?: 'filled' | 'tonal' | 'text';
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
  iconSize?: number;
  minimumHeight?: number;
  foregroundColor?: string;
}) {
  useThemeColors();
  const inactive = disabled || busy;
  const foreground = inactive
    ? colors.text + '61'
    : (foregroundColor ??
      (kind === 'filled'
        ? danger
          ? colors.onError
          : colors.onPrimary
        : kind === 'tonal'
          ? colors.onSecondaryContainer
          : danger
            ? colors.danger
            : colors.primary));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      hitSlop={
        minimumHeight < 48
          ? { top: (48 - minimumHeight) / 2, bottom: (48 - minimumHeight) / 2 }
          : undefined
      }
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minimumHeight,
        minWidth: 64,
        paddingLeft: kind === 'text' ? 12 : icon ? 16 : 24,
        paddingRight: kind === 'text' ? (icon ? 16 : 12) : 24,
        borderRadius: 24,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor:
          inactive && kind !== 'text'
            ? colors.text + '1f'
            : kind === 'filled'
              ? danger
                ? colors.danger
                : colors.primary
              : kind === 'tonal'
                ? colors.secondaryContainer
                : pressed
                  ? colors.surfaceMuted
                  : 'transparent',
        opacity: 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        <AppIcon name={icon} size={iconSize} color={foreground} />
      ) : null}
      <FlutterLabel
        variant="labelLarge"
        style={{
          fontSize: 14,
          lineHeight: 20,
          fontWeight: '500',
          color: foreground,
        }}
      >
        {label}
      </FlutterLabel>
    </Pressable>
  );
}
/** Source M3 FilterChip: 38pt visual at default scale, 48pt touch target. */
export function MaterialChip({
  label,
  selected,
  onPress,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      <View
        style={{
          minHeight: 38,
          padding: 8,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: selected ? 'transparent' : colors.border,
          backgroundColor: selected ? colors.secondaryContainer : 'transparent',
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {selected ? (
          <View style={{ width: 20, alignItems: 'center' }}>
            <AppIcon
              name="check"
              size={18}
              color={colors.onSecondaryContainer}
            />
          </View>
        ) : null}
        <FlutterLabel
          variant="labelLarge"
          style={{
            marginHorizontal: 8,
            fontSize: 14,
            lineHeight: 20,
            fontWeight: '500',
            color: selected
              ? colors.onSecondaryContainer
              : colors.textSecondary,
          }}
        >
          {label}
        </FlutterLabel>
      </View>
    </Pressable>
  );
}
export function RulePageIntro({
  title,
  description,
  icon,
  children,
}: PropsWithChildren<{
  title: string;
  description: string;
  icon: AppIconName;
}>) {
  useThemeColors();
  return (
    <View
      style={{
        padding: 24,
        borderRadius: 32,
        backgroundColor: colors.primarySoft,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
        <Text
          variant="headlineMedium"
          accessibilityRole="header"
          style={{
            flex: 1,
            fontSize: 28,
            lineHeight: 36,
            fontWeight: '700',
            color: colors.onPrimaryContainer,
          }}
        >
          {title}
        </Text>
        <AppIcon name={icon} size={32} color={colors.onPrimaryContainer} />
      </View>
      <Text
        variant="bodyMedium"
        style={{
          marginTop: 8,
          fontSize: 14,
          lineHeight: 20,
          color: colors.onPrimaryContainer,
        }}
      >
        {description}
      </Text>
      {children ? (
        <View
          style={{
            marginTop: 20,
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}
/** Source AlertDialog geometry; lives entirely inside the HTYF page root. */
export function TreeDialog({
  visible,
  title,
  icon,
  children,
  actions,
  onClose,
  maskDismiss = true,
  simple = false,
  inset = 24,
  iconSize = 32,
  standardActions = false,
  dialogWidth,
  maximumWidth,
  sourceActionsPadding = false,
  iconContent,
  titleStyle,
  titleGap,
  titleLiveRegion = false,
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  icon?: AppIconName;
  actions?: ReactNode;
  onClose: () => void;
  maskDismiss?: boolean;
  simple?: boolean;
  inset?: number;
  iconSize?: number;
  standardActions?: boolean;
  dialogWidth?: number;
  maximumWidth?: number;
  sourceActionsPadding?: boolean;
  iconContent?: ReactNode;
  titleStyle?: import('react-native').TextStyle;
  titleGap?: number;
  titleLiveRegion?: boolean;
}>) {
  useThemeColors();
  const insets = useSafeAreaInsets(),
    { width, height, fontScale } = useWindowDimensions();
  useEffect(() => {
    if (!visible) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  }, [visible, onClose]);
  if (!visible) return null;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 9000,
          elevation: 9000,
          backgroundColor: 'rgba(0,0,0,0.54)',
        },
      ]}
      accessibilityViewIsModal
    >
      <View
        style={{
          flex: 1,
          paddingHorizontal: simple ? 40 : inset,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          justifyContent: 'center',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭"
          onPress={maskDismiss ? onClose : undefined}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            width:
              dialogWidth === undefined
                ? '100%'
                : Math.min(dialogWidth, width - (simple ? 80 : inset * 2)),
            flexShrink: 1,
            maxWidth:
              maximumWidth ??
              (simple ? Math.min(560, 280 * Math.max(1, fontScale)) : 560),
            maxHeight: height - insets.top - insets.bottom - 48,
            alignSelf: 'center',
            borderRadius: 28,
            backgroundColor: colors.surfaceElevated,
            overflow: 'hidden',
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flexShrink: 1 }}
            contentContainerStyle={{
              padding: 24,
              paddingBottom: simple ? 16 : 24,
            }}
          >
            {icon || iconContent ? (
              <View style={{ alignItems: 'center', marginBottom: 16 }}>
                {iconContent ??
                  (icon ? (
                    <AppIcon
                      name={icon}
                      size={iconSize}
                      color={colors.secondary}
                    />
                  ) : null)}
              </View>
            ) : null}
            <Text
              variant={simple ? 'titleLarge' : 'headlineSmall'}
              accessibilityRole="header"
              accessibilityLiveRegion={titleLiveRegion ? 'polite' : undefined}
              style={{
                fontSize: simple ? 22 : 24,
                lineHeight: simple ? 27.94 : 32,
                fontWeight: '400',
                textAlign: icon || iconContent ? 'center' : 'left',
                color: colors.text,
                marginBottom: titleGap ?? (simple ? 12 : 16),
                ...titleStyle,
              }}
            >
              {title}
            </Text>
            {children}
          </ScrollView>
          {actions ? (
            <View
              style={{
                paddingHorizontal: 24,
                paddingTop: sourceActionsPadding ? 0 : standardActions ? 4 : 8,
                paddingBottom: sourceActionsPadding
                  ? 24
                  : standardActions
                    ? 28
                    : 24,
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                gap: 8,
              }}
            >
              {actions}
            </View>
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export { MaterialMenu } from '@/components/MaterialMenu';
export type { MaterialMenuItem } from '@/components/MaterialMenu';

type SnackBarProps = {
  message: string;
  onDismiss: () => void;
  bottomOffset?: number;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
};
/** 兼容旧页面notice状态的根提示请求；卸载/局部清空不会误删其他页面新提示。
 * 仅保留兼容接口；生产页面已直接发布请求，避免React字符串状态去重。
 */
export function MaterialSnackBar({
  message,
  onDismiss,
  bottomOffset = 0,
  duration = 2000,
  actionLabel,
  onAction,
}: SnackBarProps) {
  const handlers = useRef({ onDismiss, onAction });
  handlers.current = { onDismiss, onAction };
  const live = useRef(false);
  const request = useRef(0);
  const hasAction = !!onAction;
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    const ownRequest = ++request.current;
    if (!message) return;
    showSourceToast({
      message,
      duration,
      bottomOffset,
      actionLabel,
      onAction: hasAction ? () => handlers.current.onAction?.() : undefined,
      onDismiss: () => {
        if (live.current && request.current === ownRequest)
          handlers.current.onDismiss();
      },
    });
  }, [message, duration, actionLabel, hasAction, bottomOffset]);
  return null;
}

/** 惰性载入绘制依赖；页面只发布提示时不创建手势/动画节点。 */
export function SourceSnackBarSurface(
  props: import('@/components/SourceSnackBar').SourceSnackBarProps,
) {
  const Surface = require('./SourceSnackBar')
    .SourceSnackBarSurface as typeof import('./SourceSnackBar').SourceSnackBarSurface;
  return <Surface {...props} />;
}
