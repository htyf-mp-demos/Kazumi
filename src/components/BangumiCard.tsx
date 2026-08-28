import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/colors';
import type { BangumiItem } from '@/types/bangumi';
import {
  getBangumiCover,
  getDisplayName,
  getSecondaryName,
} from '@/types/bangumi';

type BangumiCardProps = {
  item: BangumiItem;
  onPress: () => void;
  subtitle?: string;
  compact?: boolean;
};

export function BangumiCard({
  item,
  onPress,
  subtitle,
  compact,
}: BangumiCardProps) {
  const cover = getBangumiCover(item);
  const title = getDisplayName(item);
  const resolvedSubtitle = subtitle ?? getSecondaryName(item) ?? undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${resolvedSubtitle ? `，${resolvedSubtitle}` : ''}`}
      style={({ pressed }) => [
        styles.card,
        compact && styles.cardCompact,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      <View style={[styles.coverWrap, compact && styles.coverWrapCompact]}>
        {cover ? (
          <Image
            source={{ uri: cover }}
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
        {item.ratingScore > 0 ? (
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

const styles = StyleSheet.create({
  card: {
    flex: 1,
    margin: spacing.xs,
    minWidth: 0,
  },
  cardCompact: {
    margin: spacing.xxs,
  },
  coverWrap: {
    borderRadius: radii.md,
    overflow: 'hidden',
    aspectRatio: 3 / 4,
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
    marginTop: spacing.xs,
    fontSize: 14,
    fontWeight: '600',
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
