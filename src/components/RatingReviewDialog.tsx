import jssdk from '@htyf-mp/js-sdk';
import Motion, { useAnimatedStyle } from 'react-native-reanimated';
import { sourceSheetRouteBounds } from '@/utils/source-sheet-motion';
import {
  sourceDialogBarrierAlpha,
  sourceDialogContentOpacity,
} from '@/utils/source-dialog-transition';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { SourceConnectedButtons } from '@/components/SourceConnectedButtons';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Dimensions,
  type KeyboardEvent,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import {
  MaterialButton,
  MaterialChip,
  TreeDialog,
} from '@/components/MaterialUi';
import { SourceStateAction } from '@/components/SourceStateAction';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { PageOverlay } from '@/components/PageOverlay';
import { log } from '@/services/logger';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import { getDisplayName, type BangumiItem } from '@/types/bangumi';
import {
  initialReview,
  reviewCanSubmit,
  reviewDirty,
  reviewLength,
  reviewLimit,
  reviewPayload,
  reviewTagError,
  scoreLabels,
  type RatingReview,
} from '@/utils/rating-review';

/** Opens the compact editor through the same root route as other Kazumi sheets. */
export function showRatingReviewDialog(
  item: BangumiItem,
  onSubmit: (review: RatingReview) => Promise<boolean>,
) {
  const { width, height } = Dimensions.get('window');
  const compact = width < 600 || height < 600;
  return sourceDialogRoutes.show<void>(
    handle => (
      <RatingReviewDialog
        item={item}
        onSubmit={onSubmit}
        compactSheet={compact}
        onClose={() => handle.dismiss()}
      />
    ),
    undefined,
    undefined,
    compact
      ? {
          forwardMs: 250,
          reverseMs: 200,
          zeroWhenReduced: true,
          nativeExit: false,
        }
      : undefined,
  );
}

/** Source RatingReviewDialog: bottom-aligned compact, constrained wide, dirty close and atomic submit. */
export function RatingReviewDialog({
  item,
  onClose,
  onSubmit,
  compactSheet,
}: {
  item: BangumiItem;
  onClose: () => void;
  onSubmit: (review: RatingReview) => Promise<boolean>;
  compactSheet?: boolean;
}) {
  useThemeColors();
  const navigation = useNavigation();
  const route = useSourceDialogRoute();
  const progress = route?.progress;
  const dialogOpacity = useAnimatedStyle(() => ({
    opacity: progress ? sourceDialogContentOpacity(progress.value) : 1,
  }));
  const barrierPaint = useAnimatedStyle(() => ({
    backgroundColor: `#000000${(progress ? sourceDialogBarrierAlpha(progress.value) : 138).toString(16).padStart(2, '0')}`,
  }));
  const size = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    initial = useRef(initialReview(item.interest)).current,
    savedScore = useRef(
      Math.max(0, Math.min(10, item.interest?.rate ?? 0)),
    ).current,
    editing = savedScore > 0 || initial.comment.trim() !== '',
    [draft, setDraft] = useState(initial),
    [showAll, setShowAll] = useState(false),
    [showCustom, setShowCustom] = useState(false),
    [submitting, setSubmitting] = useState(false),
    [confirmClose, setConfirmClose] = useState(false),
    [tagError, setTagError] = useState(''),
    [submitError, setSubmitError] = useState(''),
    [commentFocused, setCommentFocused] = useState(false),
    [tagFocused, setTagFocused] = useState(false),
    [commentHeight, setCommentHeight] = useState(102.4),
    custom = useRef<TextInput>(null),
    scroll = useRef<ScrollView>(null),
    active = useRef(true),
    busy = useRef(false),
    systemFont = useSettingsStore(state => state.settings.useSystemFont);
  const compact = compactSheet ?? (size.width < 600 || size.height < 600),
    popular = useMemo(
      () => [
        ...new Set(
          item.tags
            .map(tag => tag.name.trim())
            .filter(tag => tag && reviewLength(tag) <= 10),
        ),
      ],
      [item.tags],
    ),
    dirty = reviewDirty(draft, initial),
    canSubmit = !submitting && reviewCanSubmit(draft, initial, savedScore),
    gutter = size.width < 360 ? 16 : 24,
    font = systemFont ? undefined : 'MI_Sans_Regular';
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  function requestClose() {
    if (busy.current || confirmClose || !active.current) return;
    if (!dirty) onClose();
    else setConfirmClose(true);
  }
  const backRef = useRef(() => {});
  backRef.current = () => {
    if (!active.current) return;
    if (confirmClose) setConfirmClose(false);
    else requestClose();
  };
  const routeId = route?.id;
  useLayoutEffect(() => {
    if (routeId === undefined) return;
    return sourceDialogRoutes.setClose(routeId, () => backRef.current());
  }, [routeId]);
  useEffect(() => {
    if (routeId !== undefined) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => back.remove();
  }, [routeId]);
  useEffect(() => {
    if (routeId !== undefined) return;
    return navigation.addListener('beforeRemove', event => {
      event.preventDefault();
      backRef.current();
    });
  }, [navigation, routeId]);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  useEffect(() => {
    if (!compact) return;
    const update = (event: KeyboardEvent) => {
      const frame = event.endCoordinates;
      setKeyboardTop(
        frame.height > 0 && frame.width >= size.width ? frame.screenY : null,
      );
    };
    const frame = Keyboard.metrics?.();
    if (frame) setKeyboardTop(frame.width >= size.width ? frame.screenY : null);
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', update),
      Keyboard.addListener('keyboardWillChangeFrame', update),
      Keyboard.addListener('keyboardDidHide', () => setKeyboardTop(null)),
      Keyboard.addListener('keyboardWillHide', () => setKeyboardTop(null)),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [compact, size.width]);
  const keyboardInset =
    compact && keyboardTop !== null
      ? Math.max(0, size.height - keyboardTop)
      : 0;
  const shortWindow = keyboardInset > 0 && size.height - keyboardInset < 320;
  function setScore(score: number) {
    if (busy.current || score === draft.score) return;
    jssdk.triggerHaptic?.('selection');
    setDraft(old => ({ ...old, score }));
  }

  function toggleTag(tag: string) {
    if (busy.current) return;
    if (draft.tags.includes(tag)) {
      setDraft(old => ({
        ...old,
        tags: old.tags.filter(value => value !== tag),
      }));
      setTagError('');
    } else if (draft.tags.length >= 10) setTagError('最多 10 个标签');
    else {
      setDraft(old => ({ ...old, tags: [...old.tags, tag] }));
      setTagError('');
    }
  }
  function addTag() {
    if (busy.current) return;
    const value = draft.customTag.trim(),
      error = reviewTagError(value, draft.tags);
    setTagError(error);
    if (error) custom.current?.focus();
    else
      setDraft(old => ({ ...old, tags: [...old.tags, value], customTag: '' }));
  }
  async function submit() {
    if (busy.current || confirmClose || !canSubmit) return;
    let payload: RatingReview;
    try {
      payload = reviewPayload(draft);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith('吐槽最多')) {
        setSubmitError(message);
        scroll.current?.scrollTo({ y: 0, animated: true });
      } else {
        setTagError(message);
        custom.current?.focus();
      }
      return;
    }
    if (draft.customTag.trim())
      setDraft(old => ({ ...old, tags: payload.tags, customTag: '' }));
    Keyboard.dismiss();
    busy.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      if (await onSubmit(payload)) {
        if (active.current) onClose();
        return;
      }
    } catch (error) {
      log(`RatingReviewDialog: failed to submit ${String(error)}`, 'error');
    }
    if (active.current) {
      busy.current = false;
      setSubmitting(false);
      setSubmitError('发表失败，请检查网络或 Bangumi 授权');
      scroll.current?.scrollTo({ y: 0, animated: true });
    }
  }
  const paneWidth =
    compact && route
      ? sourceSheetRouteBounds(size, safe, 0.9).width
      : Math.min(640, size.width - (compact ? 0 : 48)) - safe.left - safe.right;
  const available = Math.max(
      0,
      paneWidth - gutter * 2 - 32,
    ),
    target = Math.max(48, 32 * size.fontScale + 12),
    columns =
      available >= target * 10 + 18 ? 10 : available >= target * 5 + 8 ? 5 : 2;
  const body = (
    <View
      style={{
        flex: 1,
        paddingBottom: route && compact ? keyboardInset : 0,
      }}
    >
      {!shortWindow && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: compact ? 24 : 12,
            paddingTop: compact ? 0 : 12,
            paddingBottom: compact ? 16 : 12,
            paddingRight: 24,
          }}
        >
          {!compact && (
            <ReviewIcon
              name="close"
              label="关闭"
              disabled={submitting}
              onPress={requestClose}
            />
          )}
          <FlutterText
            variant="titleLarge"
            accessibilityRole="header"
            style={{
              flex: 1,
              marginLeft: compact ? 0 : 12,
              fontWeight: compact ? '700' : undefined,
            }}
          >
            {editing ? '编辑吐槽' : '发表吐槽'}
          </FlutterText>
          {compact && (
            <ReviewIcon
              name="close"
              label="关闭"
              disabled={submitting}
              onPress={requestClose}
            />
          )}
        </View>
      )}
      <ScrollView
        ref={scroll}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: gutter,
          paddingTop: 8,
          paddingBottom: 24,
        }}
      >
        {submitError ? (
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: 'row',
              backgroundColor: colors.errorContainer,
              borderRadius: 16,
              padding: 16,
              gap: 12,
              marginBottom: 20,
            }}
          >
            <AppIcon
              name="errorOutline"
              size={24}
              color={colors.onErrorContainer}
            />
            <FlutterText
              variant="bodyMedium"
              style={{ flex: 1, color: colors.onErrorContainer }}
            >
              {submitError}
            </FlutterText>
          </View>
        ) : null}
        <FlutterText
          variant="headlineSmall"
          style={{ fontWeight: '600', marginBottom: 20 }}
        >
          {getDisplayName(item)}
        </FlutterText>
        <View
          style={{
            borderRadius: 20,
            borderWidth: commentFocused ? 2 : 1,
            borderColor: commentFocused ? colors.primary : colors.border,
            backgroundColor: colors.surfaceLowest,
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: -9,
              left: 16,
              paddingHorizontal: 4,
              backgroundColor: colors.surfaceElevated,
            }}
          >
            <FlutterText
              variant="bodySmall"
              style={{
                color: commentFocused ? colors.primary : colors.textSecondary,
              }}
            >
              吐槽
            </FlutterText>
          </View>
          <TextInput
            accessibilityLabel="吐槽"
            value={draft.comment}
            editable={!submitting}
            multiline
            textAlignVertical="top"
            autoCapitalize="sentences"
            selectionColor={colors.primary}
            cursorColor={colors.primary}
            onChangeText={comment =>
              setDraft(old => ({
                ...old,
                comment: reviewLimit(comment, 380),
              }))
            }
            onFocus={() => setCommentFocused(true)}
            onBlur={() => setCommentFocused(false)}
            onContentSizeChange={event =>
              setCommentHeight(
                Math.max(
                  102.4 * size.fontScale,
                  Math.min(
                    204.8 * size.fontScale,
                    event.nativeEvent.contentSize.height - 40,
                  ),
                ),
              )
            }
            style={{
              color: colors.text,
              fontFamily: font,
              fontSize: 16,
              lineHeight: 25.6,
              letterSpacing: 0.5,
              padding: commentFocused ? 19 : 20,
              minHeight: Math.max(102.4 * size.fontScale, commentHeight) + 40,
            }}
          />
        </View>
        <FlutterText
          variant="bodySmall"
          style={{
            color: colors.textSecondary,
            textAlign: 'right',
            paddingHorizontal: 12,
            paddingTop: 4,
          }}
        >
          {reviewLength(draft.comment)} / 380
        </FlutterText>
        <View
          style={{
            marginTop: 20,
            borderRadius: 24,
            backgroundColor: colors.secondaryContainer,
            padding: 16,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={
                draft.score === 0
                  ? '未评分'
                  : `${draft.score} 分，${scoreLabels[draft.score]}`
              }
              style={{ width: 64 }}
            >
              <FlutterText
                variant="displaySmall"
                style={{
                  textAlign: 'center',
                  fontWeight: '600',
                  color: colors.onSecondaryContainer,
                }}
              >
                {draft.score || '—'}
              </FlutterText>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <FlutterText
                variant="labelLarge"
                style={{ color: colors.onSecondaryContainer }}
              >
                评分
              </FlutterText>
              <FlutterText
                variant="titleMedium"
                style={{ marginTop: 4, color: colors.onSecondaryContainer }}
              >
                {scoreLabels[draft.score]}
              </FlutterText>
            </View>
            {draft.score !== 0 ? (
              <ReviewIcon
                name="restartAlt"
                label="清除评分"
                foreground={colors.onSecondaryContainer}
                disabled={submitting}
                onPress={() => setScore(0)}
              />
            ) : null}
          </View>
          <View style={{ marginTop: 16, gap: 8 }}>
            {Array.from({ length: 10 / columns }, (_, row) => (
              <SourceConnectedButtons
                key={row}
                segments={Array.from({ length: columns }, (_, column) => {
                  const value = row * columns + column + 1;
                  return {
                    value,
                    label: String(value),
                    accessibilityLabel: `${value} 分，${scoreLabels[value]}`,
                    tooltip: scoreLabels[value],
                  };
                })}
                selected={draft.score}
                color={colors.surfaceLowest}
                onSelected={submitting ? undefined : setScore}
              />
            ))}
          </View>
        </View>
        <View style={{ marginTop: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <FlutterText variant="titleMedium" style={{ flex: 1 }}>
              标签
            </FlutterText>
            <FlutterText
              variant="labelLarge"
              style={{ color: colors.textSecondary }}
            >
              {draft.tags.length} / 10
            </FlutterText>
          </View>
          {draft.tags.length ? (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 8,
                rowGap: 4,
                marginTop: 12,
              }}
            >
              {draft.tags.map(tag => (
                <View
                  key={tag}
                  style={{ minHeight: 48, maxWidth: '100%', justifyContent: 'center' }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      borderRadius: 8,
                      backgroundColor: colors.secondaryContainer,
                      minHeight: 36,
                      paddingLeft: 16,
                      paddingRight: 8,
                      gap: 8,
                    }}
                  >
                    <FlutterLabel
                      variant="labelLarge"
                      numberOfLines={1}
                      style={{ color: colors.onSecondaryContainer, flexShrink: 1 }}
                    >
                      {tag}
                    </FlutterLabel>
                    {!submitting ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`移除标签 ${tag}`}
                        onPress={() => toggleTag(tag)}
                        style={{ width: 24, height: 36, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <AppIcon
                          name="close"
                          size={18}
                          color={colors.onSecondaryContainer}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {popular.length ? (
            <FlutterText
              variant="labelMedium"
              style={{
                color: colors.textSecondary,
                marginTop: 12,
                marginBottom: 4,
              }}
            >
              热门标签
            </FlutterText>
          ) : null}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              rowGap: 4,
              marginTop: popular.length ? 0 : 12,
            }}
          >
            {(showAll ? popular : popular.slice(0, 6)).map(tag => (
              <MaterialChip
                key={tag}
                label={tag}
                selected={draft.tags.includes(tag)}
                disabled={submitting}
                onPress={() => toggleTag(tag)}
              />
            ))}
            {popular.length > 6 ? (
              <ReviewChip
                label={showAll ? '收起' : '更多'}
                icon={showAll ? 'expandLess' : 'expandMore'}
                disabled={submitting}
                onPress={() => setShowAll(old => !old)}
              />
            ) : null}
            {!showCustom ? (
              <ReviewChip
                label="自定义标签"
                icon="add"
                disabled={submitting}
                onPress={() => setShowCustom(true)}
              />
            ) : null}
          </View>
          {showCustom ? (
            <View style={{ marginTop: 12 }}>
              <View
                style={{
                  borderRadius: 16,
                  borderWidth: tagFocused ? 2 : 1,
                  borderColor: tagFocused ? colors.primary : colors.outline,
                  backgroundColor: colors.surfaceLowest,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                {tagFocused || draft.customTag ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: -9,
                      left: 12,
                      paddingHorizontal: 4,
                      backgroundColor: colors.surfaceElevated,
                      zIndex: 1,
                    }}
                  >
                    <FlutterText
                      variant="bodySmall"
                      style={{
                        color: tagFocused
                          ? colors.primary
                          : colors.textSecondary,
                      }}
                    >
                      自定义标签
                    </FlutterText>
                  </View>
                ) : null}
                <TextInput
                  ref={custom}
                  autoFocus
                  accessibilityLabel="自定义标签"
                  placeholder={tagFocused ? '例如：治愈' : '自定义标签'}
                  placeholderTextColor={colors.textSecondary}
                  value={draft.customTag}
                  editable={!submitting}
                  onFocus={() => setTagFocused(true)}
                  onBlur={() => setTagFocused(false)}
                  onChangeText={customTag => {
                    setTagError('');
                    setDraft(old => ({
                      ...old,
                      customTag: reviewLimit(customTag, 10),
                    }));
                  }}
                  returnKeyType="done"
                  onSubmitEditing={addTag}
                  style={{
                    minHeight: 56,
                    flex: 1,
                    color: colors.text,
                    fontFamily: font,
                    fontSize: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 16,
                  }}
                />
                <ReviewIcon
                  name="add"
                  label="添加标签"
                  disabled={submitting}
                  onPress={addTag}
                />
              </View>
              <FlutterText
                variant="bodySmall"
                style={{
                  textAlign: 'right',
                  color: colors.textSecondary,
                  paddingTop: 4,
                  paddingHorizontal: 12,
                }}
              >
                {reviewLength(draft.customTag)} / 10
              </FlutterText>
            </View>
          ) : null}
          {tagError ? (
            <FlutterText
              variant="bodySmall"
              accessibilityLiveRegion="polite"
              style={{ marginTop: 8, color: colors.danger }}
            >
              {tagError}
            </FlutterText>
          ) : null}
        </View>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <FlutterText
          variant="bodySmall"
          style={{ flex: 1, color: colors.textSecondary }}
        >
          发布至 Bangumi
        </FlutterText>
        {submitting ? (
          <View
            style={{
              minHeight: 48,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <FlutterLoadingIndicator
              size={24}
              color={colors.primary}
              accessibilityLabel="正在发表"
            />
            <FlutterText variant="bodyMedium">正在发表…</FlutterText>
          </View>
        ) : (
          <SourceStateAction
            label={submitError ? '重试' : editing ? '保存修改' : '发表'}
            icon={submitError ? 'refresh' : 'arrowUp'}
            disabled={!canSubmit}
            onPress={() => void submit()}
          />
        )}
      </View>
    </View>
  );
  const content =
    route && compact ? (
      <SourceRouteBottomSheet
        expanded
        heightFactor={0.9}
        enableDrag={false}
        onClose={requestClose}
      >
        {body}
      </SourceRouteBottomSheet>
    ) : (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        accessibilityViewIsModal
        onAccessibilityEscape={requestClose}
        style={[
          StyleSheet.absoluteFill,
          {
            zIndex: 8800,
            elevation: 8800,
            justifyContent: compact ? 'flex-end' : 'center',
            alignItems: 'center',
            padding: compact ? 0 : 24,
          },
        ]}
      >
        <Motion.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, barrierPaint]}
        />
        <Pressable
          accessibilityLabel="关闭"
          onPress={requestClose}
          style={StyleSheet.absoluteFill}
        />
        <Motion.View
          style={[
            {
              width: '100%',
              height: compact ? '90%' : Math.min(800, size.height - 48),
              maxWidth: compact ? undefined : 640,
              backgroundColor: colors.surfaceElevated,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderBottomLeftRadius: compact ? 0 : 28,
              borderBottomRightRadius: compact ? 0 : 28,
              overflow: 'hidden',
              paddingTop: compact ? 16 : safe.top,
              paddingBottom: safe.bottom,
              paddingLeft: safe.left,
              paddingRight: safe.right,
            },
            dialogOpacity,
          ]}
        >
          {body}
        </Motion.View>
      </KeyboardAvoidingView>
    );
  const layers = (
    <>
      <View
        testID="rating-review-editor-layer"
        style={StyleSheet.absoluteFill}
        pointerEvents={confirmClose ? 'none' : 'box-none'}
        accessibilityElementsHidden={confirmClose}
        importantForAccessibility={confirmClose ? 'no-hide-descendants' : 'auto'}
      >
        {content}
      </View>
      {confirmClose ? (
        <TreeDialog
          visible
          title="放弃编辑？"
          icon="editNote"
          iconSize={24}
          inset={40}
          sourceActionsPadding
          onClose={() => setConfirmClose(false)}
          standardActions
          actions={
            <>
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <MaterialButton
                  kind="text"
                  minimumHeight={40}
                  label="继续编辑"
                  onPress={() => setConfirmClose(false)}
                />
              </View>
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <MaterialButton
                  kind="text"
                  minimumHeight={40}
                  label="放弃编辑"
                  onPress={() => {
                    setConfirmClose(false);
                    onClose();
                  }}
                />
              </View>
            </>
          }
        >
          <FlutterText variant="bodyMedium">未保存的修改将丢失。</FlutterText>
        </TreeDialog>
      ) : null}
    </>
  );
  return route ? layers : <PageOverlay>{layers}</PageOverlay>;
}
function ReviewIcon({
  name,
  label,
  onPress,
  disabled,
  foreground = colors.textSecondary,
}: {
  name: AppIconName;
  label: string;
  onPress: () => void;
  disabled: boolean;
  foreground?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? foreground + '1a' : 'transparent',
      })}
    >
      <AppIcon
        name={name}
        color={disabled ? colors.text + '61' : foreground}
        size={24}
      />
    </Pressable>
  );
}
function ReviewChip({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 8,
          paddingVertical: 8,
          paddingHorizontal: 8,
          gap: 8,
        }}
      >
        <AppIcon name={icon} size={18} />
        <FlutterLabel variant="labelLarge" style={{ marginRight: 8 }}>
          {label}
        </FlutterLabel>
      </View>
    </Pressable>
  );
}
