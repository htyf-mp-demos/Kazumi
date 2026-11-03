import { Pressable, View } from 'react-native';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText as Text } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import type { BangumiItem } from '@/types/bangumi';
import { timelineSupportingText } from '@/utils/timeline';
import { colors, useThemeColors } from '@/theme/colors';

/** Source BangumiTimelineCard:144/160pt minimum, growing with text,28pt card,
 * 16pt cover corners and metadata/rating footer. Dimensions are logical points;
 * the parent and card share timelineMetrics so grid height cannot clip text. */
export function TimelineCard({
  item,
  compact,
  height,
  showRating,
  watching,
  onPress,
}: {
  item: BangumiItem;
  compact: boolean;
  height: number;
  showRating: boolean;
  watching: boolean;
  onPress: () => void;
}) {
  useThemeColors();
  const supporting = timelineSupportingText(item),
    cover = item.images.large ?? '',
    title = item.nameCn.trim() || item.name.trim();
  // Source merges title, supporting metadata and the rating semantics into the
  // card's single button. An explicit title-only label would hide that content.
  const semanticLabel = [
    title,
    supporting,
    showRating
      ? item.ratingScore > 0
        ? `评分 ${item.ratingScore.toFixed(1)}`
        : '暂无评分'
      : '',
    watching ? '正在追' : '',
  ]
    .filter(Boolean)
    .join('\n');
  const width = compact ? 80 : 88;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={semanticLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        height,
        borderRadius: 28,
        overflow: 'hidden',
        padding: 12,
        backgroundColor: colors.surface,
        flexDirection: 'row',
        gap: compact ? 12 : 16,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width,
          height: height - 24,
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        {cover ? (
          <SourceNetworkImage uri={cover} width={width} height={height - 24} />
        ) : (
          <View
            style={{
              flex: 1,
              backgroundColor: colors.surfaceHighest,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="movieOutline" size={24} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          variant="titleMedium"
          numberOfLines={2}
          style={{
            color: colors.text,
            fontSize: 16,
            lineHeight: 24,
            fontWeight: '700',
          }}
        >
          {title}
        </Text>
        {supporting ? (
          <Text
            variant="bodySmall"
            numberOfLines={1}
            style={{
              color: colors.textSecondary,
              fontSize: 12,
              lineHeight: 16,
              marginTop: 8,
            }}
          >
            {supporting}
          </Text>
        ) : null}
        {showRating || watching ? (
          <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: 12 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                {showRating ? (
                  item.ratingScore > 0 ? (
                    <View
                      accessible
                      accessibilityLabel={`评分 ${item.ratingScore.toFixed(1)}`}
                      style={{
                        backgroundColor: colors.secondaryContainer,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 99,
                        flexDirection: 'row',
                        gap: 4,
                        alignItems: 'center',
                      }}
                    >
                      <AppIcon
                        name="star"
                        size={16}
                        color={colors.onSecondaryContainer}
                      />
                      <FlutterLabel
                        variant="labelMedium"
                        style={{
                          color: colors.onSecondaryContainer,
                          fontSize: 12,
                          lineHeight: 16,
                          fontWeight: '700',
                        }}
                      >
                        {item.ratingScore.toFixed(1)}
                      </FlutterLabel>
                    </View>
                  ) : (
                    <Text
                      variant="labelMedium"
                      numberOfLines={1}
                      style={{
                        color: colors.textSecondary,
                        fontSize: 12,
                        lineHeight: 16,
                      }}
                    >
                      暂无评分
                    </Text>
                  )
                ) : null}
              </View>
              {watching ? (
                <View accessible accessibilityLabel="正在追">
                  <AppIcon name="bookmark" size={20} color={colors.primary} />
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
