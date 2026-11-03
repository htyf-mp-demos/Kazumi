import { NetworkImage } from '@/components/NetworkImage';
import { FlutterText } from '@/components/FlutterText';
import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '@/theme/colors';
import type { BangumiItem } from '@/types/bangumi';
import { getBangumiCover, getDisplayName } from '@/types/bangumi';
type BangumiCardProps = {
  item: BangumiItem;
  onPress: () => void;
  subtitle?: string;
  compact?: boolean;
  columns?: number;
  showScore?: boolean;
  sourceGrid?: { width: number; height: number; fontScale: number };
};
export function BangumiCard({
  item,
  onPress,
  subtitle,
  compact,
  columns = 3,
  showScore = false,
  sourceGrid,
}: BangumiCardProps) {
  useThemeColors();
  const styles = useStyles();
  const cover = getBangumiCover(item);
  const title = getDisplayName(item);
  const resolvedSubtitle = subtitle;
  if (sourceGrid) {
    const available = sourceGrid.height - sourceGrid.width / 0.65 - 4;
    const lines = Math.max(
      1,
      Math.min(
        3,
        Math.floor(available / (20 * Math.min(1.1, sourceGrid.fontScale))),
      ),
    );
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={onPress}
        android_ripple={{ color: colors.text + '14' }}
        style={{
          width: sourceGrid.width,
          height: sourceGrid.height,
          borderRadius: 12,
          overflow: 'hidden',
          backgroundColor: colors.surface,
        }}
      >
        {({ pressed }) => (
          <>
            <NetworkImage
              uri={cover}
              resizeMode="cover"
              style={{
                width: sourceGrid.width,
                height: sourceGrid.width / 0.65,
                borderRadius: 12,
              }}
            />
            <FlutterText
              numberOfLines={lines}
              maxFontSizeMultiplier={1.1}
              style={{
                flex: 1,
                marginTop: 3,
                marginHorizontal: 5,
                marginBottom: 1,
                fontSize: 14,
                lineHeight: 20,
                letterSpacing: 0.3,
                fontWeight: '500',
                color: colors.text,
              }}
            >
              {title}
            </FlutterText>
            {pressed ? (
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: colors.text + '14' },
                ]}
              />
            ) : null}
          </>
        )}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${resolvedSubtitle ? `，${resolvedSubtitle}` : ''}`}
      style={({ pressed }) => [
        styles.card,
        { maxWidth: `${100 / columns}%` },
        compact && styles.cardCompact,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      <View style={[styles.coverWrap, compact && styles.coverWrapCompact]}>
        {cover ? (
          <NetworkImage
            uri={cover}
            style={styles.cover}
            resizeMode="cover"
            fadeDuration={180}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={[styles.cover, styles.coverPlaceholder]}>
            <Text style={styles.placeholderText}>无封面</Text>
          </View>
        )}
        {showScore && item.ratingScore > 0 ? (
          <View style={styles.scoreBadge}>
            <Text style={styles.scoreText}>{item.ratingScore.toFixed(1)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      {resolvedSubtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {resolvedSubtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}
const useStyles = () =>
  StyleSheet.create({
    card: {
      flex: 1,
      margin: spacing.xxs,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      overflow: 'hidden',
      minWidth: 0,
    },
    cardCompact: {
      margin: spacing.xxs,
    },
    coverWrap: {
      overflow: 'hidden',
      aspectRatio: 0.65,
      backgroundColor: colors.surfaceMuted,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    coverWrapCompact: {
      aspectRatio: 16 / 9,
    },
    cover: {
      width: '100%',
      height: '100%',
    },
    coverPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    placeholderText: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    scoreBadge: {
      position: 'absolute',
      right: 6,
      bottom: 6,
      backgroundColor: colors.cardOverlay,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radii.sm,
    },
    scoreText: {
      color: colors.onPrimary,
      fontSize: 11,
      fontWeight: '700',
    },
    title: {
      marginTop: 3,
      marginHorizontal: 5,
      marginBottom: 5,
      minHeight: 38,
      fontSize: 14,
      fontWeight: '500',
      color: colors.text,
      lineHeight: 19,
    },
    subtitle: {
      marginTop: 3,
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    cardPressed: {
      opacity: 0.72,
      transform: [{ scale: 0.985 }],
    },
  });
