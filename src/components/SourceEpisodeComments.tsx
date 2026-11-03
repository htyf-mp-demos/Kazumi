import { useEffect, useRef, useState } from 'react';
import Motion, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText } from './FlutterText';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { AppIcon, type AppIconName } from './AppIcon';
import { MaterialButton } from './MaterialUi';
import { SourceState } from './SourceState';
import { UserCommentCard } from './UserCommentCard';
import { useThemeColors } from '@/theme/colors';
import type { useSourceEpisodeComments } from '@/hooks/useSourceEpisodeComments';
import { sourceCommentEpisodeType } from '@/services/source-episode-comments';
import type { JsonObject } from '@/services/content-api';
import type { OpenImageGallery } from '@/utils/photo-view';

/** EpisodeCommentsView: discussion selection is independent of playback. Keep
 * retained row identities on sort, reset scroll on discussion episode change,
 * reserve the metadata subtitle line and show failures without discarding data.
 * The owner hook stays mounted when the episodes tab covers this view. */
export function SourceEpisodeComments({
  state,
  onImage,
}: {
  state: ReturnType<typeof useSourceEpisodeComments>;
  onImage: OpenImageGallery;
}) {
  const palette = useThemeColors(),
    safe = useSafeAreaInsets(),
    { width, fontScale } = useWindowDimensions();
  const [layoutWidth, setLayoutWidth] = useState<number>(),
    [expanded, setExpanded] = useState(new Set<JsonObject>());
  const ids = useRef(new WeakMap<JsonObject, number>()),
    next = useRef(0);
  const available = layoutWidth ?? width,
    gutter = available > 760 ? (available - 728) / 2 : 16,
    toolbarWidth = available - 2 * gutter - 4,
    stacked = toolbarWidth < 310 || 14 * fontScale > 19;
  const {
    comments,
    selected,
    episodeInfo: info,
    loading,
    error,
    ascending,
  } = state;
  const number = info?.episode ?? selected,
    translated = info?.nameCn ?? '',
    original = info?.name ?? '',
    title = translated || original || `第 ${number} 集`,
    subtitle = original && original !== title ? original : '',
    type = info ? sourceCommentEpisodeType(info.type) : 'EP';
  const count = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <FlutterText
        variant="titleMedium"
        style={{ color: palette.text, fontWeight: '700' }}
      >
        讨论
      </FlutterText>
      {(!loading && !error) || comments.length ? (
        <View
          testID="episode-comments-count"
          style={{
            marginLeft: 8,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 20,
            backgroundColor: palette.secondaryContainer,
          }}
        >
          <FlutterText
            variant="labelLarge"
            style={{ color: palette.onSecondaryContainer }}
          >
            {String(comments.length)}
          </FlutterText>
        </View>
      ) : null}
    </View>
  );
  const actions = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <DiscussionButton
        label={ascending ? '最早优先' : '最新优先'}
        icon="arrowUp"
        reverse={!ascending}
        disabled={comments.length <= 1}
        onPress={state.toggleSort}
        textButton
        foreground={
          comments.length <= 1 ? palette.text + '61' : palette.primary
        }
      />
      <View style={{ marginLeft: 4 }}>
        <DiscussionButton
          label={loading ? '正在加载评论' : '刷新评论'}
          icon="refresh"
          iconOnly
          busy={loading}
          disabled={loading}
          onPress={() => void state.refresh()}
          foreground={palette.onSecondaryContainer}
          background={palette.secondaryContainer}
        />
      </View>
    </View>
  );
  return (
    <View
      style={{ flex: 1, backgroundColor: palette.background }}
      onLayout={e => setLayoutWidth(e.nativeEvent.layout.width)}
    >
      <ScrollView
        key={selected}
        testID="episode-comments-scroll"
        showsVerticalScrollIndicator={false}
      >
        <View
          testID="episode-comments-header"
          style={{
            marginTop: 16,
            marginHorizontal: gutter,
            borderRadius: 28,
            padding: 20,
            backgroundColor: palette.primarySoft,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                backgroundColor: palette.primary,
              }}
            >
              <FlutterText
                variant="titleSmall"
                style={{ color: palette.onPrimary, fontWeight: '700' }}
              >
                {`${type} ${number}`.trim()}
              </FlutterText>
            </View>
            <DiscussionButton
              label="切换分集"
              icon="videoLibraryOutline"
              onPress={() => void state.select()}
              foreground={palette.primary}
              background={palette.background}
            />
          </View>
          <FlutterText
            variant="titleLarge"
            accessibilityRole="header"
            style={{
              marginTop: 16,
              fontWeight: '700',
              color: palette.onPrimaryContainer,
              lineHeight: 22 * 1.3,
            }}
          >
            {title}
          </FlutterText>
          <FlutterText
            testID="episode-comments-subtitle"
            variant="bodySmall"
            numberOfLines={1}
            style={{
              marginTop: 6,
              color: palette.onPrimaryContainer,
              lineHeight: 18,
              minHeight: 18 * fontScale,
            }}
          >
            {subtitle}
          </FlutterText>
        </View>
        <View
          testID="episode-comments-toolbar"
          style={{
            marginLeft: gutter + 4,
            marginRight: gutter,
            marginTop: 16,
            marginBottom: 12,
            ...(stacked
              ? { alignItems: 'flex-start' }
              : {
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }),
          }}
        >
          {count}
          {stacked ? (
            <View style={{ marginTop: 4, alignSelf: 'flex-end' }}>
              {actions}
            </View>
          ) : (
            actions
          )}
        </View>
        {!loading && error && !comments.length ? (
          <SourceState
            error
            icon="cloudOff"
            title="评论暂时未能加载"
            message="请检查网络后重试，或切换分集查看讨论。"
            actions={
              <DiscussionButton
                stateAction
                icon="refresh"
                label="重新加载"
                foreground={palette.onPrimary}
                background={palette.primary}
                onPress={() => void state.refresh()}
              />
            }
          />
        ) : !loading && !comments.length ? (
          <SourceState icon="chatOutline" title="本集还没有讨论" />
        ) : null}
        {comments.length ? (
          <>
            {error ? (
              <View
                style={{
                  marginHorizontal: gutter,
                  marginBottom: 12,
                  paddingLeft: 16,
                  paddingRight: 8,
                  paddingVertical: 4,
                  borderRadius: 16,
                  backgroundColor: palette.errorContainer,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <FlutterText
                  variant="bodyMedium"
                  style={{ flex: 1, color: palette.onErrorContainer }}
                >
                  刷新失败，已保留现有讨论
                </FlutterText>
                <MaterialButton
                  kind="text"
                  label="重试"
                  foregroundColor={palette.onErrorContainer}
                  onPress={() => void state.refresh()}
                />
              </View>
            ) : null}
            <View style={{ marginHorizontal: gutter }}>
              {comments.map(row => {
                if (!ids.current.has(row)) ids.current.set(row, ++next.current);
                return (
                  <UserCommentCard
                    key={ids.current.get(row)}
                    row={row}
                    expanded={expanded.has(row)}
                    onImage={onImage}
                    onToggle={() =>
                      setExpanded(old => {
                        const live = new Set(
                          comments.filter(item => old.has(item)),
                        );
                        if (live.has(row)) live.delete(row);
                        else live.add(row);
                        return live;
                      })
                    }
                  />
                );
              })}
            </View>
            <FlutterText
              variant="labelMedium"
              style={{
                paddingHorizontal: 16,
                paddingTop: 8,
                paddingBottom: 24,
                color: palette.textSecondary,
                textAlign: 'center',
              }}
            >{`已显示全部 ${comments.length} 条讨论 · 来自 Bangumi`}</FlutterText>
          </>
        ) : null}
        <View style={{ height: safe.bottom }} />
      </ScrollView>
    </View>
  );
}

/** Source FilledButton/TextButton/IconButton explicit48point slots and state
 * layers. Disabled refresh retains tonal colors; sorting uses onSurface38%.
 * Full InkSparkle/ripple and native focus traversal remain acceptance work. */
function DiscussionButton({
  label,
  icon,
  foreground,
  background = 'transparent',
  onPress,
  disabled = false,
  busy = false,
  iconOnly = false,
  textButton = false,
  reverse = false,
  stateAction = false,
}: {
  label: string;
  icon: AppIconName;
  foreground: string;
  background?: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  iconOnly?: boolean;
  textButton?: boolean;
  reverse?: boolean;
  stateAction?: boolean;
}) {
  const [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false),
    [down, setDown] = useState(false);
  const reduced = useReducedMotion(),
    radius = useSharedValue(28),
    { fontScale } = useWindowDimensions();
  useEffect(() => {
    radius.value = withTiming(down ? 16 : 28, {
      duration: reduced ? 0 : 200,
      easing: Easing.linear,
    });
    return () => cancelAnimation(radius);
  }, [down, radius, reduced]);
  const shape = useAnimatedStyle(() => ({
    // A StadiumBorder stays a capsule when large text raises the body height.
    borderRadius: stateAction ? radius.value : 10000,
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        minWidth: stateAction ? 64 : 48,
        minHeight: 48,
        width: iconOnly ? 48 : undefined,
      }}
    >
      {({ pressed }) => (
        <Motion.View
          testID={stateAction ? 'episode-comments-retry-action' : undefined}
          style={[
            {
              minWidth: stateAction ? 64 : 48,
              minHeight: 48,
              width: iconOnly ? 48 : undefined,
              paddingLeft: stateAction
                ? 24
                : iconOnly
                  ? 0
                  : textButton
                    ? 12
                    : 16,
              paddingRight: stateAction ? 24 : iconOnly ? 0 : 16,
              paddingVertical: stateAction ? 12 : 0,
              backgroundColor: background,
              overflow: 'hidden',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12 - 4 * Math.max(1, Math.min(2, fontScale)),
            },
            shape,
          ]}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor:
                foreground +
                (disabled
                  ? '00'
                  : pressed || focus
                    ? '1a'
                    : hover
                      ? '14'
                      : '00'),
            }}
          />
          {busy ? (
            <FlutterLoadingIndicator
              size={24}
              color={foreground}
              accessibilityLabel={label}
            />
          ) : (
            <View
              style={
                reverse ? { transform: [{ rotate: '180deg' }] } : undefined
              }
            >
              <AppIcon
                name={icon}
                size={iconOnly ? 24 : stateAction ? 20 : 18}
                color={foreground}
              />
            </View>
          )}
          {iconOnly ? null : (
            <FlutterText variant="labelLarge" style={{ color: foreground }}>
              {label}
            </FlutterText>
          )}
        </Motion.View>
      )}
    </Pressable>
  );
}
