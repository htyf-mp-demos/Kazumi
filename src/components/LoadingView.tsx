import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
export function LoadingView({
  label = '正在加载内容…',
  fill = false,
}: {
  label?: string;
  fill?: boolean;
}) {
  useThemeColors();
  const styles = useStyles();
  return (
    <View
      style={[styles.wrap, fill && styles.fill]}
      accessibilityRole="progressbar"
    >
      <View style={styles.indicatorWrap}>
        <ActivityIndicator color={colors.primary} />
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}
export function EmptyState({
  message,
  actionLabel,
  onAction,
  description,
  icon = 'collection',
  fill = false,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  description?: string;
  icon?: AppIconName;
  fill?: boolean;
}) {
  useThemeColors();
  const styles = useStyles();
  return (
    <View style={[styles.wrap, fill && styles.fill]} accessibilityRole="alert">
      <View style={styles.emptyIcon}>
        <AppIcon name={icon} size={28} color={colors.primary} />
      </View>
      <Text style={styles.message}>{message}</Text>
      {description ? (
        <Text style={styles.description}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.action,
            pressed && styles.actionPressed,
          ]}
          onPress={onAction}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
const useStyles = () =>
  StyleSheet.create({
    wrap: {
      paddingVertical: 32,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    fill: {
      flex: 1,
      paddingBottom: 72,
    },
    indicatorWrap: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 18,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    label: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    message: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
      textAlign: 'center',
      paddingHorizontal: 24,
    },
    description: {
      maxWidth: 280,
      paddingHorizontal: 24,
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    action: {
      minHeight: 44,
      paddingHorizontal: 18,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primarySoft,
    },
    actionPressed: {
      opacity: 0.65,
    },
    actionText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '700',
    },
  });
