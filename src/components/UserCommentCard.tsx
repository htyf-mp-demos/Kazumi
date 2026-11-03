import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { RichText } from '@/components/RichText';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { SourceSkeleton, SkeletonBone } from '@/components/SourceSkeleton';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sourceCommentDate } from '@/utils/subject-comment';
import { easeInOutCubicEmphasized } from '@/theme/source-motion';
import type { JsonObject } from '@/services/content-api';
import type { OpenImageGallery } from '@/utils/photo-view';
import { colors, useThemeColors } from '@/theme/colors';

/** Source UserCommentsCard.character: two-reply preview, persistent expansion and source surface. */
export function UserCommentCard({
  row,
  expanded,
  onToggle,
  onImage,
}: {
  row: JsonObject;
  expanded: boolean;
  onToggle: () => void;
  onImage: OpenImageGallery;
}) {
  useThemeColors();
  const replies: JsonObject[] = Array.isArray(row.replies) ? row.replies : [],
    visible = expanded || replies.length <= 2 ? replies.length : 2;
  const reduced = useReducedMotion(),
    measured = useRef(0),
    height = useRef(new Animated.Value(0)).current,
    turn = useRef(new Animated.Value(expanded ? 1 : 0)).current;
  const [animating, setAnimating] = useState(false);
  useEffect(() => {
    Animated.timing(turn, {
      toValue: expanded ? 1 : 0,
      duration: reduced ? 0 : 200,
      useNativeDriver: true,
    }).start();
    return () => turn.stopAnimation();
  }, [turn, expanded, reduced]);
  useEffect(() => () => height.stopAnimation(), [height]);
  function toggle() {
    if (!reduced && measured.current > 0) {
      height.stopAnimation();
      height.setValue(measured.current);
      setAnimating(true);
    }
    onToggle();
  }
  return (
    <View
      style={{
        marginBottom: 12,
        padding: 16,
        borderRadius: 24,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      <CommentAuthor row={row} />
      <View style={{ marginTop: 16 }}>
        <CommentBody row={row} onImage={onImage} />
      </View>
      {replies.length ? (
        <View style={{ marginTop: 20 }}>
          <View
            style={{
              marginLeft: 4,
              marginBottom: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AppIcon name="forumOutline" size={16} color={colors.primary} />
            <FlutterLabel
              variant="labelLarge"
              style={{ color: colors.primary }}
            >{`${replies.length} 条回复`}</FlutterLabel>
          </View>
          <Animated.View
            style={{
              overflow: 'hidden',
              height: animating ? height : undefined,
            }}
          >
            <View
              onLayout={event => {
                const next = event.nativeEvent.layout.height;
                measured.current = next;
                if (animating)
                  Animated.timing(height, {
                    toValue: next,
                    duration: 300,
                    easing: easeInOutCubicEmphasized,
                    useNativeDriver: false,
                  }).start(({ finished }) => {
                    if (finished) setAnimating(false);
                  });
              }}
            >
              {replies.slice(0, visible).map((reply, index) => (
                <View
                  key={index}
                  style={{
                    marginTop: index ? 3 : 0,
                    padding: 12,
                    backgroundColor: colors.surfaceHighest,
                    borderTopLeftRadius: index ? 4 : 16,
                    borderTopRightRadius: index ? 4 : 16,
                    borderBottomLeftRadius: index === visible - 1 ? 16 : 4,
                    borderBottomRightRadius: index === visible - 1 ? 16 : 4,
                  }}
                >
                  <CommentAuthor row={reply} compact />
                  <View style={{ marginTop: 10 }}>
                    <CommentBody row={reply} onImage={onImage} />
                  </View>
                </View>
              ))}
            </View>
          </Animated.View>
          {replies.length > 2 ? (
            <View
              style={{
                marginTop: 8,
                backgroundColor: colors.secondaryContainer,
                borderRadius: 16,
                overflow: 'hidden',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={
                  expanded
                    ? '收起回复'
                    : `展开其余 ${replies.length - 2} 条回复`
                }
                onPress={toggle}
                style={({ pressed }) => ({
                  minHeight: 48,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  backgroundColor: pressed
                    ? colors.onSecondaryContainer + '14'
                    : 'transparent',
                  borderRadius: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                })}
              >
                <Animated.View
                  style={{
                    transform: [
                      {
                        rotate: turn.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', '180deg'],
                        }),
                      },
                    ],
                  }}
                >
                  <AppIcon
                    name="expandMore"
                    size={20}
                    color={colors.onSecondaryContainer}
                  />
                </Animated.View>
                <FlutterLabel
                  variant="labelLarge"
                  style={{ color: colors.onSecondaryContainer }}
                >
                  {expanded
                    ? '收起回复'
                    : `展开其余 ${replies.length - 2} 条回复`}
                </FlutterLabel>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
function CommentAuthor({
  row,
  compact,
}: {
  row: JsonObject;
  compact?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <SourceNetworkImage
        avatar
        uri={String(row.user?.avatar?.large ?? '')}
        width={compact ? 32 : 44}
      />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <FlutterText
          variant="titleSmall"
          numberOfLines={2}
          style={{ color: colors.text, fontWeight: '700' }}
        >
          {String(row.user?.nickname || row.user?.username || '')}
        </FlutterText>
        <FlutterText
          variant="labelSmall"
          style={{ marginTop: 2, color: colors.textSecondary }}
        >
          {sourceCommentDate(Number(row.createdAt ?? 0))}
        </FlutterText>
      </View>
    </View>
  );
}
function CommentBody({
  row,
  onImage,
}: {
  row: JsonObject;
  onImage: OpenImageGallery;
}) {
  const content = String(row.content ?? '');
  return content ? (
    <RichText
      text={content}
      onImage={onImage}
      style={{ fontSize: 14, lineHeight: 14 * 1.65, color: colors.text }}
    />
  ) : (
    <FlutterText
      variant="bodyMedium"
      style={{ color: colors.textSecondary, lineHeight: 14 * 1.65 }}
    >
      该评论已被删除
    </FlutterText>
  );
}
export function UserCommentSkeleton() {
  useThemeColors();
  return (
    <View
      style={{
        marginBottom: 12,
        borderRadius: 24,
        backgroundColor: colors.surface,
        padding: 16,
        overflow: 'hidden',
      }}
    >
      <SourceSkeleton height={100}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <SkeletonBone width={44} height={44} />
          <View style={{ marginLeft: 12, gap: 2 }}>
            <SkeletonBone width={96} height={14} />
            <SkeletonBone width={64} height={11} />
          </View>
        </View>
        <View style={{ height: 16 }} />
        {[0, 1].map(index => (
          <View key={index} style={{ paddingVertical: 3 }}>
            <SkeletonBone height={14} width={index ? '65%' : '100%'} />
          </View>
        ))}
      </SourceSkeleton>
    </View>
  );
}
