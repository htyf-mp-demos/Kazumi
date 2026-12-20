import type { ReactNode } from 'react';
import { View } from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import type { AppIconName } from '@/components/AppIcon';
import { StateIconBadge } from '@/components/StateIconBadge';
import { useThemeColors } from '@/theme/colors';
/** Canonical shrink-wrapped GeneralEmptyState / GeneralErrorWidget. */
export function SourceState({
  title,
  icon,
  error,
  message,
  actions,
  compact = false,
  palette,
}: {
  title: string;
  icon: AppIconName;
  error?: boolean;
  message?: string;
  actions?: ReactNode;
  compact?: boolean;
  palette?: ReturnType<typeof useThemeColors>;
}) {
  const theme = useThemeColors();
  const colors = palette ?? theme;
  return (
    <View
      style={{
        alignItems: 'center',
        paddingHorizontal: compact ? 16 : 24,
        paddingVertical: compact ? 16 : error ? 24 : 40,
      }}
    >
      <View style={{ width: '100%', maxWidth: 440, alignItems: 'center' }}>
        <StateIconBadge
          icon={icon}
          size={compact ? (error ? 48 : 56) : error ? 80 : 88}
          iconSize={compact ? (error ? 24 : 28) : 36}
          background={error ? colors.errorContainer : colors.secondaryContainer}
          foreground={
            error ? colors.onErrorContainer : colors.onSecondaryContainer
          }
        />
        <Text
          variant={
            compact ? 'titleMedium' : error ? 'headlineSmall' : 'titleLarge'
          }
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={{
            color: colors.text,
            textAlign: 'center',
            width: '100%',
            fontWeight: '700',
            marginTop: compact ? 16 : 24,
          }}
        >
          {title}
        </Text>
        {message ? (
          <Text
            variant="bodyMedium"
            style={{
              marginTop: 8,
              color: colors.textSecondary,
              textAlign: 'center',
              width: '100%',
            }}
          >
            {message}
          </Text>
        ) : null}
        {actions ? (
          <View
            style={{
              marginTop: compact ? 16 : 24,
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            {actions}
          </View>
        ) : null}
      </View>
    </View>
  );
}
