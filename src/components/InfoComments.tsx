import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { SourceState } from '@/components/SourceState';
import { InfoListError } from '@/components/InfoLists';
import { MaterialButton } from '@/components/MaterialUi';
import { SourceSkeleton, SkeletonBone } from '@/components/SourceSkeleton';
import type { SubjectTabState } from '@/services/subject-session';
import type { JsonObject } from '@/services/content-api';
import { readSubjectComment, sourceCommentDate } from '@/utils/subject-comment';
import { colors, useThemeColors } from '@/theme/colors';

const writeLabel = '下面我简单喵两句';
export function InfoComments({
  state,
  own,
  hasReview,
  onReview,
  onRetry,
  availableHeight = 0,
}: {
  state: SubjectTabState;
  own?: JsonObject;
  hasReview: boolean;
  onReview: () => void;
  onRetry: () => void;
  availableHeight?: number;
}) {
  useThemeColors();
  const [entryHeight, setEntryHeight] = useState(72);
  const loading = state.phase === 'loading' || state.phase === 'idle',
    showEmpty =
      state.hasLoaded &&
      !loading &&
      state.phase !== 'error' &&
      !state.rows.length &&
      !hasReview;
  const rows = own
    ? [own, ...state.rows.filter(row => row.user?.id !== own.user?.id)]
    : state.rows;
  return (
    <View>
      {!own && !showEmpty ? (
        <View
          onLayout={event => setEntryHeight(event.nativeEvent.layout.height)}
        >
          <InfoReviewEntry hasReview={hasReview} onReview={onReview} />
        </View>
      ) : null}
      {rows.length ? (
        rows.map((row, index) => (
          <SubjectCommentRow
            key={`${row.user?.id}-${index}`}
            row={row}
            own={own === row}
            divider={index > 0}
            onReview={onReview}
          />
        ))
      ) : state.phase === 'error' ? (
        <View
          style={{
            marginHorizontal: -16,
            minHeight: Math.max(0, availableHeight - entryHeight),
            justifyContent: 'center',
          }}
        >
          <InfoListError title="评论加载失败" onRetry={onRetry} />
        </View>
      ) : showEmpty ? (
        <View
          style={{
            marginHorizontal: -16,
            minHeight: availableHeight,
            justifyContent: 'center',
          }}
        >
          <SourceState
            title="暂无吐槽"
            icon="chatOutline"
            actions={
              <MaterialButton
                label={writeLabel}
                kind="text"
                onPress={onReview}
              />
            }
          />
        </View>
      ) : (
        Array.from({ length: 4 }, (_, index) => (
          <View key={index} style={{ paddingVertical: 16 }}>
            <SourceSkeleton height={100}>
              <View style={{ flexDirection: 'row' }}>
                <SkeletonBone width={36} height={36} />
                <View style={{ marginLeft: 8, gap: 8 }}>
                  <SkeletonBone width={80} height={14} />
                  <SkeletonBone width={60} height={14} />
                </View>
              </View>
              <View style={{ height: 8 }} />
              <View style={{ paddingVertical: 3 }}>
                <SkeletonBone height={14} />
              </View>
              <View style={{ paddingVertical: 3 }}>
                <SkeletonBone width="65%" height={14} />
              </View>
              <CommentDivider />
            </SourceSkeleton>
          </View>
        ))
      )}
    </View>
  );
}

export function InfoReviewEntry({
  hasReview,
  onReview,
}: {
  hasReview: boolean;
  onReview: () => void;
}) {
  useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onReview}
      style={({ pressed }) => ({
        marginTop: 12,
        marginBottom: 8,
        minHeight: 48,
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: pressed ? colors.text + '14' : colors.surface,
      })}
    >
      <FlutterText
        variant="labelLarge"
        style={{ flex: 1, color: colors.textSecondary }}
      >
        {hasReview ? '编辑' : writeLabel}
      </FlutterText>
      <View style={{ marginLeft: 8 }}>
        <AppIcon name="chevronRight" size={20} />
      </View>
    </Pressable>
  );
}
export function SubjectCommentRow({
  row,
  own,
  divider,
  onReview,
}: {
  row: JsonObject;
  own?: boolean;
  divider?: boolean;
  onReview: () => void;
}) {
  useThemeColors();
  return (
    <View>
      {divider ? <CommentDivider /> : null}
      {own ? (
        <View
          style={{
            marginVertical: 12,
            borderRadius: 12,
            backgroundColor: colors.surfaceHighest,
          }}
        >
          <CommentCard row={row} own />
          <View
            style={{
              alignItems: 'flex-end',
              paddingHorizontal: 8,
              paddingBottom: 8,
            }}
          >
            <MaterialButton label="编辑" kind="text" onPress={onReview} />
          </View>
        </View>
      ) : (
        <CommentCard row={row} />
      )}
    </View>
  );
}

function CommentDivider() {
  return (
    <View
      style={{ height: 16, justifyContent: 'center', marginHorizontal: 10 }}
    >
      <View style={{ height: 0.5, backgroundColor: colors.border }} />
    </View>
  );
}
function CommentCard({ row, own }: { row: JsonObject; own?: boolean }) {
  const comment = readSubjectComment(row);
  return (
    <View style={{ padding: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <SourceNetworkImage
          uri={String(comment.user.avatar?.large ?? '')}
          width={40}
          avatar
        />
        <View style={{ flex: 1, marginHorizontal: 8 }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              columnGap: 5,
              rowGap: 4,
              alignItems: 'center',
            }}
          >
            <FlutterText
              selectable
              variant="bodyMedium"
              style={{ color: colors.text }}
            >
              {String(comment.user.nickname ?? '')}
            </FlutterText>
            {own ? (
              <View
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: 4,
                  paddingHorizontal: 2,
                }}
              >
                <FlutterText
                  style={{
                    fontSize: 12,
                    lineHeight: 120 / 7,
                    color: colors.primarySoft,
                  }}
                >
                  我的吐槽
                </FlutterText>
              </View>
            ) : null}
          </View>
          <FlutterText
            selectable
            variant="bodyMedium"
            style={{ color: colors.text }}
          >
            {sourceCommentDate(comment.updatedAt)}
          </FlutterText>
        </View>
        <View
          style={{ flexDirection: 'row', width: 100, height: 20 }}
          accessibilityLabel={`${comment.rate} 分`}
        >
          {Array.from({ length: 5 }, (_, index) => (
            <View key={index} style={{ width: 20, height: 20 }}>
              <AppIcon name="star" size={20} color={colors.text + '61'} />
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width:
                    Math.min(1, Math.max(0, comment.rate / 2 - index)) * 20,
                  height: 20,
                  overflow: 'hidden',
                }}
              >
                <AppIcon name="star" size={20} color={colors.text} />
              </View>
            </View>
          ))}
        </View>
      </View>
      <FlutterText
        selectable
        variant="bodyMedium"
        style={{ marginTop: 8, color: colors.text }}
      >
        {comment.text}
      </FlutterText>
    </View>
  );
}
