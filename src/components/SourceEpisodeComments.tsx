import { useEffect, useRef, useState } from 'react';
import Motion, {
  cancelAnimation,
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useDiscussionPosition } from '@/hooks/useDiscussionPosition';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Pressable, FlatList, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText } from './FlutterText';
import { FlutterLabel } from './FlutterLabel';
import { SourceIconButton } from './SourceIconButton';
import { useEpisodeSelectorInk } from './useEpisodeSelectorInk';
import { AppIcon, type AppIconName } from './AppIcon';
import { MaterialButton } from './MaterialUi';
import { SourceState } from './SourceState';
import { UserCommentCard, UserCommentSkeleton } from './UserCommentCard';
import { useThemeColors } from '@/theme/colors';
import type { useSourceEpisodeComments } from '@/hooks/useSourceEpisodeComments';
import { sourceCommentEpisodeType } from '@/services/source-episode-comments';
import { SourceConnectedButtons } from '@/components/SourceConnectedButtons';
import type { JsonObject } from '@/services/content-api';
import type { OpenImageGallery } from '@/utils/photo-view';

/** EpisodeCommentsView: discussion selection is independent of playback. Keep
 * discussion position local to the selected episode and sort order, and show
 * failures without discarding data.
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
  const reduced = useReducedMotion();
  const selectorInk = useEpisodeSelectorInk(palette.text);
  const [layoutWidth, setLayoutWidth] = useState<number>();
  const { expanded, setExpanded } = state;
  const reading = useDiscussionPosition(state.position);
  const ids = useRef(new WeakMap<JsonObject, number>()),
    next = useRef(0);
  const available = layoutWidth ?? width,
    gutter = available > 760 ? (available - 728) / 2 : 16,
    compactSort = available - 2 * gutter < 324 || fontScale > 1.25;
  const {
    comments,
    selected,
    episodeInfo: info,
    loading,
    error,
    ascending,
  } = state;
  const number = info?.episode || selected,
    translated = info?.nameCn.trim() ?? '',
    original = info?.name.trim() ?? '',
    title = translated || original || `第 ${number} 集`,
    subtitle = original && original !== title ? original : '',
    type = info ? sourceCommentEpisodeType(info.type) : 'EP',
    badge = [type, number].filter(Boolean).join(' ');
  const count = (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
      <FlutterLabel nativePaint
        numberOfLines={1}
        variant="titleMedium"
        style={{ color: palette.text, fontWeight: '700' }}
      >
        讨论
      </FlutterLabel>
      {(!loading && !error) || comments.length ? (
        <View
          testID="episode-comments-count"
          style={{
            marginLeft: 8,
            paddingHorizontal: 8,
            paddingVertical: 2,
            borderRadius: 12,
            backgroundColor: palette.surfaceElevated,
          }}
        >
          <FlutterLabel nativePaint
            numberOfLines={1}
            variant="labelMedium"
            style={{
              color: palette.textSecondary,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {String(comments.length)}
          </FlutterLabel>
        </View>
      ) : null}
    </View>
  );
  const actions = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {compactSort ? (
        <DiscussionButton
          label={ascending ? '最早优先' : '最新优先'}
          icon={ascending ? 'arrowUpwardRounded' : 'arrowDownwardRounded'}
          disabled={comments.length <= 1}
          onPress={state.toggleSort}
          background={palette.surfaceContainer}
          foreground={
            comments.length <= 1 ? palette.text + '61' : palette.textSecondary
          }
        />
      ) : (
        <SourceConnectedButtons<boolean> nativePaint
          expanded={false}
          segments={[
            { value: false, label: '最新' },
            { value: true, label: '最早' },
          ]}
          selected={ascending}
          onSelected={
            comments.length > 1
              ? value => {
                  if (value !== ascending) state.toggleSort();
                }
              : undefined
          }
        />
      )}
      <View style={{ marginLeft: 4 }}>
        <SourceIconButton
          label={loading ? '正在加载评论' : '刷新评论'}
          icon="refresh"
          iconSize={20}
          tonal
          loading={loading}
          disabled={loading}
          onPress={() => void state.refresh()}
        />
      </View>
    </View>
  );
  return (
    <View
      style={{ flex: 1, backgroundColor: palette.background }}
      onLayout={e => setLayoutWidth(e.nativeEvent.layout.width)}
    >
      <FlatList<JsonObject>
        {...reading}
        key={`${selected}:${ascending}`}
        testID="episode-comments-scroll"
        showsVerticalScrollIndicator={false}
        data={comments}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        keyExtractor={row => {
          if (!ids.current.has(row)) ids.current.set(row, ++next.current);
          return String(ids.current.get(row));
        }}
        extraData={expanded}
        ListHeaderComponent={
          <>
            <Pressable
              testID="episode-comments-header"
              accessibilityRole="button"
              accessibilityLabel={`切换讨论分集，${badge}，${title}`}
              {...selectorInk.handlers}
              onPress={() => {
                selectorInk.confirm();
                void state.select();
              }}
              style={{
                marginTop: 10,
                marginHorizontal: gutter,
                borderRadius: 16,
                overflow: 'hidden',
                backgroundColor: palette.surface,
              }}
            >
              <Motion.View
                layout={
                  reduced
                    ? undefined
                    : LinearTransition.duration(200).easing(
                        Easing.bezier(0.215, 0.61, 0.355, 1),
                      )
                }
                style={{
                  paddingStart: 14,
                  paddingEnd: 12,
                  paddingVertical: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                {selectorInk.layer}
                <View
                  style={{
                    minWidth: 34,
                    minHeight: 34,
                    borderRadius: 12,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    backgroundColor: palette.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FlutterText nativePaint
                    variant="labelLarge"
                    style={{
                      color: palette.onPrimaryContainer,
                      fontWeight: '800',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {badge}
                  </FlutterText>
                </View>
                <View style={{ flex: 1, marginStart: 12, marginEnd: 4 }}>
                  <FlutterText nativePaint
                    variant="titleMedium"
                    numberOfLines={2}
                    style={{
                      color: palette.text,
                      fontWeight: '700',
                      lineHeight: 20,
                    }}
                  >
                    {title}
                  </FlutterText>
                  {subtitle ? (
                    <FlutterText nativePaint
                      testID="episode-comments-subtitle"
                      variant="bodySmall"
                      numberOfLines={1}
                      style={{ marginTop: 2, color: palette.textSecondary }}
                    >
                      {subtitle}
                    </FlutterText>
                  ) : null}
                </View>
                <AppIcon
                  name="unfoldMore"
                  size={20}
                  color={palette.textSecondary}
                />
              </Motion.View>
            </Pressable>
            <View
              testID="episode-comments-toolbar"
              style={{
                marginHorizontal: gutter,
                marginTop: 8,
                paddingVertical: 4,
                marginBottom: 6,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {count}
              {actions}
            </View>
            {loading && !comments.length ? (
              <View
                style={{
                  marginHorizontal: gutter,
                  paddingTop: 6,
                  paddingBottom: 24,
                }}
              >
                {[0, 1, 2, 3].map(index => (
                  <UserCommentSkeleton key={index} />
                ))}
              </View>
            ) : !loading && error && !comments.length ? (
              <SourceState
                error
                icon="cloudOff"
                title="评论暂时未能加载"
                message="请检查网络连接后重试。"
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
              <SourceState
                icon="chatOutline"
                title="本集还没有讨论"
                actions={
                  <DiscussionButton
                    stateAction
                    icon="swap"
                    label="切换分集"
                    foreground={palette.onSecondaryContainer}
                    background={palette.secondaryContainer}
                    onPress={() => void state.select()}
                  />
                }
              />
            ) : null}
            {comments.length > 0 && error && !loading ? (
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
                <FlutterText nativePaint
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
          </>
        }
        renderItem={({ item: row }) => (
          <View style={{ marginHorizontal: gutter }}>
            <UserCommentCard
              row={row}
              expanded={expanded.has(row)}
              onImage={onImage}
              onToggle={() =>
                setExpanded(old => {
                  const live = new Set(comments.filter(item => old.has(item)));
                  if (live.has(row)) live.delete(row);
                  else live.add(row);
                  return live;
                })
              }
            />
          </View>
        )}
        ListFooterComponent={
          <View style={{ paddingBottom: safe.bottom }}>
            {comments.length > 0 ? (
              <FlutterText nativePaint
                variant="labelMedium"
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 8,
                  paddingBottom: 24,
                  color: palette.textSecondary,
                  textAlign: 'center',
                }}
              >{`已显示全部 ${comments.length} 条讨论 · 来自 Bangumi`}</FlutterText>
            ) : null}
          </View>
        }
      />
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
  stateAction = false,
}: {
  label: string;
  icon: AppIconName;
  foreground: string;
  background?: string;
  onPress: () => void;
  disabled?: boolean;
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
      accessibilityState={{ disabled }}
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
      }}
    >
      {({ pressed }) => (
        <Motion.View
          testID={
            stateAction
              ? icon === 'swap'
                ? 'episode-comments-switch-action'
                : 'episode-comments-retry-action'
              : undefined
          }
          style={[
            {
              minWidth: stateAction ? 64 : 48,
              minHeight: 48,
              paddingLeft: stateAction ? 24 : 16,
              paddingRight: stateAction ? 24 : 16,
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
          <AppIcon
            name={icon}
            size={stateAction ? 20 : 18}
            color={foreground}
          />
          <FlutterText variant="labelLarge" style={{ color: foreground }}>
            {label}
          </FlutterText>
        </Motion.View>
      )}
    </Pressable>
  );
}
