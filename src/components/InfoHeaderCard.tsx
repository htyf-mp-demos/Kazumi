import { useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { CachedImage } from '@/components/CachedImage';
import { CollectButton } from '@/components/CollectButton';
import { ScoreDistribution } from '@/components/ScoreDistribution';
import { AppIcon } from '@/components/AppIcon';
import { SourceSkeleton, SkeletonBone } from '@/components/SourceSkeleton';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { colors, useThemeColors } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';
import {
  getBangumiCover,
  getDisplayName,
  type BangumiItem,
  type CollectTypeValue,
} from '@/types/bangumi';

/** Source BangumiInfoCardV: 300pt card and equal loose flex allocations. */
export function InfoHeaderCard({
  item,
  type,
  onCollect,
  loading = false,
}: {
  item: BangumiItem;
  type: CollectTypeValue;
  onCollect: (value: CollectTypeValue) => void;
  loading?: boolean;
}) {
  useThemeColors();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const showRating = useSettingsStore(state => state.settings.showRating);
  const [width, setWidth] = useState(Math.min(950, screenWidth - 32)),
    [titleHeight, setTitleHeight] = useState(32);
  const height = Math.max(0, 300 - titleHeight - 16),
    wide = showRating && screenWidth >= 600 && !loading;
  const part = Math.max(0, (width - 16) / (wide ? 3 : 2));
  const coverWidth = Math.min(height * 0.65, part);
  const date = item.airDate || '2000-11-11',
    rank = showRating ? `#${item.rank}` : '***';
  const votes = showRating ? `${item.votes ?? 0} 人评分:` : '*** 人评分:';
  const score = showRating
    ? Number.isInteger(item.ratingScore)
      ? item.ratingScore.toFixed(1)
      : String(item.ratingScore)
    : '***';
  const naturalWidth = useMemo(
    () =>
      Math.max(
        ...[
          ['放送开始:', 14, 400],
          [date, 20, 700],
          [votes, 14, 400],
          ['Bangumi Ranked:', 14, 400],
          [rank, 20, 700],
        ].map(
          ([text, size, weight]) =>
            measureFlutterTextWidth(
              String(text),
              Number(size) * fontScale,
              Number(weight),
            ) ?? String(text).length * Number(size) * fontScale,
        ),
        loading
          ? (measureFlutterTextWidth('10.0 ********', 20 * fontScale, 700) ??
              160 * fontScale)
          : (measureFlutterTextWidth(score, 16 * fontScale, 700) ??
              score.length * 16 * fontScale) + 108,
      ),
    [date, votes, rank, score, fontScale, loading],
  );
  const naturalHeight = (loading ? 145.714285714 : 140) * fontScale + 16;
  const scale = Math.min(
    1,
    part / Math.max(1, naturalWidth),
    Math.max(0, height - 48) / Math.max(1, naturalHeight),
  );
  return (
    <View
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={{ height: 300, width: '100%', maxWidth: 950, alignSelf: 'center' }}
    >
      <FlutterText
        variant="headlineSmall"
        numberOfLines={2}
        style={{ color: colors.text }}
        onLayout={event => setTitleHeight(event.nativeEvent.layout.height)}
      >
        {getDisplayName(item)}
      </FlutterText>
      <View
        style={{
          height,
          marginTop: 16,
          flexDirection: 'row',
          alignItems: 'flex-start',
        }}
      >
        <CachedImage
          accessibilityLabel={getDisplayName(item)}
          source={
            getBangumiCover(item) ? { uri: getBangumiCover(item) } : undefined
          }
          style={{
            width: coverWidth,
            height: coverWidth / 0.65,
            borderRadius: 12,
          }}
        />
        <View style={{ width: 16 }} />
        <MetadataColumn loading={loading} width={part} height={height}>
          <View
            style={{
              height: naturalHeight * scale + 8,
              width: part,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: naturalWidth,
                transform: [{ scale }],
                transformOrigin: 'top left',
              }}
            >
              <FlutterText
                bone={loading}
                variant="bodyMedium"
                style={{ color: colors.text }}
              >
                放送开始:
              </FlutterText>
              <FlutterText
                bone={loading}
                style={{
                  fontSize: 20,
                  lineHeight: (20 * 20) / 14,
                  fontWeight: '700',
                  color: colors.primary,
                }}
              >
                {date}
              </FlutterText>
              <View style={{ height: 8 }} />
              <FlutterText
                bone={loading}
                variant="bodyMedium"
                style={{ color: colors.text }}
              >
                {votes}
              </FlutterText>
              {loading ? (
                <FlutterText
                  bone
                  style={{
                    fontSize: 20,
                    lineHeight: (20 * 20) / 14,
                    fontWeight: '700',
                  }}
                >
                  {'10.0 ********'}
                </FlutterText>
              ) : (
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <FlutterLabel
                    style={{
                      fontSize: 16,
                      lineHeight: (16 * 20) / 14,
                      fontWeight: '700',
                      color: colors.primary,
                    }}
                  >
                    {score}
                  </FlutterLabel>
                  <RatingStars rating={showRating ? item.ratingScore / 2 : 0} />
                </View>
              )}
              <View style={{ height: 8 }} />
              <FlutterText
                bone={loading}
                variant="bodyMedium"
                style={{ color: colors.text }}
              >
                Bangumi Ranked:
              </FlutterText>
              <FlutterText
                bone={loading}
                style={{
                  fontSize: 20,
                  lineHeight: (20 * 20) / 14,
                  fontWeight: '700',
                  color: colors.primary,
                }}
              >
                {rank}
              </FlutterText>
            </View>
          </View>
          {loading ? (
            <SkeletonBone width={120} height={40} />
          ) : (
            <CollectButton type={type} onChange={onCollect} extended />
          )}
        </MetadataColumn>
        {wide ? (
          <View style={{ width: part }}>
            <ScoreDistribution
              counts={item.votesCount ?? []}
              totalVotes={item.votes}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
function MetadataColumn({
  loading,
  width,
  height,
  children,
}: {
  loading: boolean;
  width: number;
  height: number;
  children: React.ReactNode;
}) {
  const content = (
    <View
      style={{
        width,
        height,
        alignItems: 'flex-start',
        justifyContent: 'space-between',
      }}
    >
      {children}
    </View>
  );
  return loading ? (
    <SourceSkeleton width={width} height={height}>
      {content}
    </SourceSkeleton>
  ) : (
    content
  );
}
function RatingStars({ rating }: { rating: number }) {
  return (
    <View
      style={{ flexDirection: 'row', width: 100, height: 20 }}
      accessibilityLabel={`${rating * 2} 分`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <View key={index} style={{ width: 20, height: 20 }}>
          <AppIcon name="star" size={20} color={colors.text + '61'} />
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: Math.max(0, Math.min(1, rating - index)) * 20,
              height: 20,
              overflow: 'hidden',
            }}
          >
            <AppIcon name="star" size={20} color={colors.primary} />
          </View>
        </View>
      ))}
    </View>
  );
}
