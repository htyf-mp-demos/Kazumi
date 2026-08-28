import { type ReactNode } from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import jssdk from '@htyf-mp/js-sdk';

import { AppIcon } from '@/components/AppIcon';
import { colors, spacing, typography } from '@/theme/colors';

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  large?: boolean;
};

type CapsuleRect = ReturnType<typeof jssdk.getMenuButtonBoundingClientRect>;

export function getCapsuleHeaderLayout(
  screenWidth: number,
  safeAreaTop: number,
  capsule: CapsuleRect,
  pixelRatio = 1,
) {
  const scale =
    capsule.right > screenWidth + 1 && pixelRatio > 1 ? pixelRatio : 1;
  const normalized = {
    top: capsule.top / scale,
    right: capsule.right / scale,
    bottom: capsule.bottom / scale,
    left: capsule.left / scale,
    width: capsule.width / scale,
    height: capsule.height / scale,
  };
  const valid =
    normalized.width > 0 &&
    normalized.height > 0 &&
    normalized.left > 0 &&
    normalized.left < screenWidth &&
    normalized.right <= screenWidth + 1;

  if (!valid) {
    return {
      paddingTop: safeAreaTop + spacing.xxs,
      toolbarMinHeight: 44,
      toolbarPaddingRight: 0,
    };
  }

  return {
    paddingTop: Math.max(safeAreaTop, normalized.top - spacing.xxs),
    toolbarMinHeight: Math.max(44, normalized.height + spacing.xs),
    toolbarPaddingRight: Math.max(
      0,
      screenWidth - normalized.left + spacing.sm - spacing.md,
    ),
  };
}

export function ScreenHeader({
  title,
  subtitle,
  showBack,
  onBack,
  right,
  large,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const menuButton = jssdk.getMenuButtonBoundingClientRect();
  const capsuleLayout = getCapsuleHeaderLayout(
    screenWidth,
    insets.top,
    menuButton,
    PixelRatio.get(),
  );
  const hasToolbar = Boolean(showBack || right);

  const titleBlock = (
    <>
      <Text
        accessibilityRole="header"
        style={[styles.title, large && styles.titleLarge]}
      >
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </>
  );

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingTop: capsuleLayout.paddingTop,
        },
      ]}
    >
      {hasToolbar ? (
        <>
          <View
            style={[
              styles.row,
              {
                minHeight: capsuleLayout.toolbarMinHeight,
                paddingRight: capsuleLayout.toolbarPaddingRight,
              },
            ]}
          >
            {showBack ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="返回"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.backBtn,
                  pressed && styles.pressed,
                ]}
                onPress={onBack}
              >
                <AppIcon name="back" color={colors.primary} size={24} />
                <Text style={styles.backText}>返回</Text>
              </Pressable>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
            <View style={styles.right}>{right}</View>
          </View>
          {titleBlock}
        </>
      ) : (
        <View
          style={{
            minHeight: capsuleLayout.toolbarMinHeight,
            paddingRight: capsuleLayout.toolbarPaddingRight,
          }}
        >
          {titleBlock}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.sm,
    marginLeft: -6,
  },
  backText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '600',
  },
  backPlaceholder: {
    width: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xxs,
  },
  titleLarge: {
    fontSize: typography.largeTitle,
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: spacing.xxs,
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  pressed: {
    opacity: 0.55,
  },
});
