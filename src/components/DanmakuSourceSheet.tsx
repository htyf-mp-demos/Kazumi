import { isSourceDockedKeyboard } from '@/utils/source-keyboard-inset';
import { SOURCE_SPLIT_ROW_GAP } from '@/utils/source-split-row';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type KeyboardEvent,
  type TextInputProps,
} from 'react-native';
import {
  FlatList as GestureFlatList,
  ScrollView as GestureScrollView,
} from 'react-native-gesture-handler';
import Motion, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sourceSheetSize } from './SourcePickerSheet';
import { FlutterText } from './FlutterText';
import { FlutterLabel } from './FlutterLabel';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { AppIcon, type AppIconName } from './AppIcon';
import { SourceIconButton } from './SourceIconButton';
import { SourceState } from './SourceState';
import { SourceStateAction } from './SourceStateAction';
import { MaterialButton } from './MaterialUi';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { DanmakuSourceRow } from './DanmakuSourceRow';
import { useSourceDialogAction, useSourceDialogRoute } from './SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useDanmakuSourceSheet } from '@/hooks/useDanmakuSourceSheet';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';
import { cubic } from '@/theme/source-motion';
import { sourceDialogBarrierAlpha } from '@/utils/source-dialog-transition';
import { sourceTrim } from '@/utils/source-string';
import type { DanmakuAnime, DanmakuEpisode } from '@/services/danmaku';

type Options = Parameters<typeof useDanmakuSourceSheet>[0];
/** A root KazumiDialog route,with the root adaptive surface owning its
 * portrait250/200ms motion and the right-side120ms route in landscape. */
export function showDanmakuSourceSheet(options: Omit<Options, 'onClose'>) {
  const window = Dimensions.get('window');
  const presentation = window.width > window.height ? 'landscape' : 'portrait';
  return sourceDialogRoutes.show(
    handle => (
      <DanmakuSourceSheet
        {...options}
        presentation={presentation}
        onClose={() => handle.dismiss()}
      />
    ),
    undefined,
    undefined,
    {
      forwardMs: presentation === 'landscape' ? 120 : 250,
      reverseMs: presentation === 'landscape' ? 120 : 200,
      zeroWhenReduced: true,
      nativeExit: false,
    },
  );
}
export function DanmakuSourceSheet({
  presentation,
  ...options
}: Options & { presentation: 'portrait' | 'landscape' }) {
  const state = useDanmakuSourceSheet(options),
    palette = useThemeColors(),
    system = useSourceSystemFont();
  const window = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    route = useSourceDialogRoute();
  const routeId = route?.id;
  const dismiss = useSourceDialogAction(options.onClose);
  const Scroll = presentation === 'portrait' ? GestureScrollView : ScrollView;
  const AnimeList = presentation === 'portrait'
    ? GestureFlatList<DanmakuAnime>
    : FlatList<DanmakuAnime>;
  useLayoutEffect(
    () =>
      routeId === undefined
        ? undefined
        : sourceDialogRoutes.setClose(routeId, dismiss),
    [routeId, dismiss],
  );
  const width =
    presentation === 'landscape'
      ? Math.min(440, window.width * 0.46)
      : sourceSheetSize(window.width, window.height, 0.88).width;
  const intrinsic = state.step === 'anime' && !state.loading && !state.error;
  const [keyboardFrame, setKeyboardFrame] = useState(() => Keyboard.metrics?.() ?? null);
  const docked = isSourceDockedKeyboard(
    keyboardFrame, window, Dimensions.get('screen').height, Platform.OS === 'ios',
  );
  const keyboardInset = docked && keyboardFrame
    ? Math.max(0, window.height - keyboardFrame.screenY)
    : 0;
  const keyboard = useSharedValue(keyboardInset);
  const compactSearch =
    presentation === 'landscape' &&
    state.step === 'search' &&
    !state.loading &&
    keyboardInset > 0;
  useEffect(() => {
    const show = (event: KeyboardEvent) => setKeyboardFrame(event.endCoordinates);
    const hide = () => setKeyboardFrame(null);
    const subscriptions = [
      Keyboard.addListener('keyboardWillChangeFrame', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, []);
  useEffect(() => {
    keyboard.value = withTiming(keyboardInset, { duration: 180, easing: Easing.linear });
    return () => cancelAnimation(keyboard);
  }, [keyboard, keyboardInset]);
  const keyboardStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.value,
  }));
  const progress = route?.progress;
  const sideMotion = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: progress
          ? (1 - cubic(progress.value, 0, 0, 0.58, 1)) * width
          : 0,
      },
    ],
  }));
  const barrier = useAnimatedStyle(() => ({
    backgroundColor: `#000000${(progress ? sourceDialogBarrierAlpha(progress.value) : 138).toString(16).padStart(2, '0')}`,
  }));
  const body = (
    <Motion.View
      style={[intrinsic ? { flexShrink: 1 } : { flex: 1 }, keyboardStyle]}
    >
      <View
        testID="danmaku-sheet-header"
        style={{
          paddingTop: compactSearch ? 4 : 14,
          paddingBottom: compactSearch ? 4 : 8,
        }}
      >
        <View
          style={{
            paddingHorizontal: 24,
            paddingBottom: compactSearch ? 0 : 8,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {state.step !== 'search' && !state.loading ? (
            <View style={{ marginRight: 12 }}>
              <SourceIconButton label="返回" icon="back" onPress={state.goBack} />
            </View>
          ) : null}
          <FlutterText
            accessibilityRole="header"
            sourceSystemFont={system}
            variant="titleLarge"
            style={{ flex: 1, fontWeight: '700', color: palette.text }}
          >
            {state.step === 'search'
              ? '选择弹幕源'
              : state.step === 'anime'
                ? '选择番剧'
                : '选择分集'}
          </FlutterText>
          <View style={{ marginLeft: 12 }}>
            <SourceIconButton label="关闭" icon="close" onPress={dismiss} />
          </View>
        </View>
        {state.step !== 'search' ? (
          <FlutterText
            sourceSystemFont={system}
            variant="bodySmall"
            numberOfLines={1}
            style={{ marginHorizontal: 24, color: palette.text }}
          >
            {state.step === 'anime'
              ? sourceTrim(state.keyword)
              : state.animeTitle}
          </FlutterText>
        ) : null}
        <View style={{ height: 10 }} />
        <View style={{ marginHorizontal: 24, flexDirection: 'row', gap: 6 }}>
          {['search', 'anime', 'episode'].map((step, index) => (
            <StepMarker
              key={step}
              color={
                index === ['search', 'anime', 'episode'].indexOf(state.step)
                  ? palette.primary
                  : index < ['search', 'anime', 'episode'].indexOf(state.step)
                    ? palette.primarySoft
                    : palette.border
              }
            />
          ))}
        </View>
      </View>
      {state.loading ? (
        <View
          style={{
            flex: 1,
            paddingVertical: 48,
            paddingHorizontal: 20,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <FlutterLoadingIndicator
              size={22}
              accessibilityLabel={
                state.step === 'episode'
                  ? state.episodes.length
                    ? '切换中…'
                    : '加载分集…'
                  : '搜索中…'
              }
            />
            <FlutterText
              sourceSystemFont={system}
              variant="bodyMedium"
              style={{ color: palette.text }}
            >
              {state.step === 'episode'
                ? state.episodes.length
                  ? '切换中…'
                  : '加载分集…'
                : '搜索中…'}
            </FlutterText>
          </View>
        </View>
      ) : state.step === 'search' ? (
        <>
          <View
            style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 }}
          >
            <SheetField
              value={state.keyword}
              onChangeText={state.setKeyword}
              onSubmitEditing={() => void state.search()}
              placeholder="番剧名称"
              autoFocus
              returnKeyType="search"
              search
            />
          </View>
          <Scroll
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 8,
              paddingBottom: 20,
            }}
          >
            {state.error ? (
              <FlutterText style={{ color: palette.danger, marginBottom: 12 }}>
                {state.error}
              </FlutterText>
            ) : null}
            {state.recent.length ? (
              <>
                <FlutterText
                  sourceSystemFont={system}
                  variant="labelLarge"
                  style={{ color: palette.text }}
                >
                  最近搜索
                </FlutterText>
                <View style={{ height: 10 }} />
                <View
                  style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
                >
                  {state.recent.map((keyword, i) => (
                    <SheetChip
                      key={`${keyword}:${i}`}
                      label={keyword}
                      icon="historyPlain"
                      onPress={() => void state.searchRecent(keyword)}
                    />
                  ))}
                </View>
              </>
            ) : null}
          </Scroll>
          <View
            testID="danmaku-sheet-search-actions"
            style={{
              borderTopWidth: 1,
              borderTopColor: palette.border,
              paddingHorizontal: 20,
              paddingTop: compactSearch ? 4 : 12,
              paddingBottom: compactSearch ? 4 : 18,
              flexDirection: 'row',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <MaterialButton
              kind="text"
              label="取消"
              onPress={dismiss}
            />
            <SourceStateAction
              label="搜索"
              icon="search"
              onPress={() => void state.search()}
            />
          </View>
        </>
      ) : state.error ? (
        <Scroll
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        >
          <SourceState
            compact
            error={state.step === 'episode'}
            icon={
              state.step === 'episode'
                ? 'subtitlesOffOutline'
                : 'searchOffPlain'
            }
            title={state.error}
            actions={
              <SourceStateAction
                tonal
                label={state.step === 'episode' ? '返回番剧' : '返回搜索'}
                onPress={state.goBack}
              />
            }
          />
        </Scroll>
      ) : state.step === 'anime' ? (
        <>
          {state.hasMore ? (
            <FlutterText
              testID="danmaku-result-hint"
              sourceSystemFont={system}
              variant="bodySmall"
              style={{
                paddingHorizontal: 20,
                paddingTop: 4,
                paddingBottom: 12,
                color: palette.textSecondary,
              }}
            >
              仅显示部分结果
            </FlutterText>
          ) : null}
          <AnimeList
            testID="danmaku-anime-list"
            data={state.animes}
            keyExtractor={anime => String(anime.animeId)}
            keyboardShouldPersistTaps="handled"
            style={{ flexShrink: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 4,
              paddingBottom: 20,
            }}
            ItemSeparatorComponent={AnimeResultSeparator}
            renderItem={({ item: anime, index }) => (
              <DanmakuSourceRow
                width={width - 40}
                title={anime.animeTitle}
                subtitle={anime.typeDescription || undefined}
                first={index === 0}
                last={index === state.animes.length - 1}
                onPress={() => void state.selectAnime(anime)}
              />
            )}
          />
        </>
      ) : (
        <>
          {state.showTools ? (
            <EpisodeTools
              state={state}
              portrait={presentation === 'portrait'}
            />
          ) : null}
          <EpisodeList
            key={state.episodeRestore.revision}
            state={state}
            width={width - 40}
            portrait={presentation === 'portrait'}
          />
        </>
      )}
    </Motion.View>
  );
  if (presentation === 'portrait')
    return (
      <SourceRouteBottomSheet expanded={!intrinsic} onClose={dismiss}>
        {body}
      </SourceRouteBottomSheet>
    );
  return (
    <Motion.View
      style={[StyleSheet.absoluteFill, barrier]}
      accessibilityViewIsModal
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="关闭弹幕源面板"
        onPress={dismiss}
        style={StyleSheet.absoluteFill}
      />
      <Motion.View
        testID="danmaku-side-panel"
        style={[
          {
            width,
            height: '100%',
            alignSelf: 'flex-end',
            borderTopLeftRadius: 28,
            borderBottomLeftRadius: 28,
            overflow: 'hidden',
            backgroundColor: palette.background,
            paddingBottom: safe.bottom,
          },
          sideMotion,
        ]}
      >
        {body}
      </Motion.View>
    </Motion.View>
  );
}
function StepMarker({ color }: { color: string }) {
  const value = useSharedValue(color),
    reduced = useReducedMotion();
  useEffect(() => {
    value.value = withTiming(color, {
      duration: reduced ? 10 : 200,
      easing: Easing.linear,
    });
    return () => cancelAnimation(value);
  }, [color, value, reduced]);
  const style = useAnimatedStyle(() => ({ backgroundColor: value.value }));
  return (
    <Motion.View style={[{ flex: 1, height: 4, borderRadius: 2 }, style]} />
  );
}
function SheetField({
  search = false,
  dense = false,
  jump,
  ...props
}: TextInputProps & { search?: boolean; dense?: boolean; jump?: () => void }) {
  const palette = useThemeColors(),
    system = useSourceSystemFont(),
    keyboard = useKeyboardAppearance();
  return (
    <View
      style={{
        height: dense ? 46 : undefined,
        minHeight: dense ? undefined : 56,
        borderRadius: 16,
        backgroundColor: palette.surfaceHighest,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      {search ? (
        <View style={{ width: 48, alignItems: 'center' }}>
          <AppIcon
            name="search"
            size={dense ? 18 : 24}
            color={palette.textSecondary}
          />
        </View>
      ) : (
        <View style={{ width: 12 }} />
      )}
      <TextInput
        {...props}
        accessibilityLabel={props.placeholder}
        style={[
          {
            flex: 1,
            minWidth: 0,
            paddingVertical: dense ? 10 : 16,
            paddingHorizontal: 0,
            color: palette.text,
            fontSize: 16,
            lineHeight: 24,
            letterSpacing: 0.5,
            fontFamily: system ? undefined : 'MI_Sans_Regular',
            includeFontPadding: false,
          },
          props.style,
        ]}
        keyboardAppearance={keyboard}
        placeholderTextColor={palette.textSecondary}
        selectionColor={palette.primary}
        submitBehavior="blurAndSubmit"
      />
      {jump ? (
        <SourceIconButton
          label="跳转"
          icon="arrowForwardPlain"
          iconSize={18}
          onPress={jump}
        />
      ) : props.value ? (
        <SourceIconButton
          iconSize={18}
          label="清空"
          icon="closePlain"
          onPress={() => props.onChangeText?.('')}
        />
      ) : (
        <View style={{ width: 12 }} />
      )}
    </View>
  );
}
function SheetChip({
  label,
  selected,
  icon,
  onPress,
}: {
  label: string;
  selected?: boolean;
  icon?: AppIconName;
  onPress: () => void;
}) {
  const palette = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const isSegment = selected !== undefined;
  const labelPadding = 8 - 4 * Math.max(0, Math.min(1, fontScale - 1));
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const foreground = selected ? palette.onSecondaryContainer : palette.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{ minHeight: isSegment ? 32 : 48, maxWidth: '100%', justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <View style={{
          minHeight: isSegment ? 32 : 38,
          borderRadius: 8,
          overflow: 'hidden',
          backgroundColor: selected ? palette.secondaryContainer : 'transparent',
          paddingHorizontal: 8,
          paddingVertical: isSegment ? 0 : 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}>
          {!selected || pressed || focused || hovered ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  borderRadius: 8,
                  borderWidth: selected ? 0 : 1,
                  borderColor: palette.border,
                  backgroundColor: pressed || focused
                    ? foreground + '1a'
                    : hovered
                      ? foreground + '14'
                      : undefined,
                },
              ]}
            />
          ) : null}
          {icon ? (
            <AppIcon name={icon} size={16} color={palette.textSecondary} />
          ) : null}
          <FlutterLabel
            numberOfLines={1}
            variant="labelLarge"
            style={{
              marginHorizontal: labelPadding,
              flexShrink: 1,
              color: foreground,
            }}
          >
            {label}
          </FlutterLabel>
        </View>
      )}
    </Pressable>
  );
}
function EpisodeTools({
  state,
  portrait,
}: {
  state: ReturnType<typeof useDanmakuSourceSheet>;
  portrait: boolean;
}) {
  const palette = useThemeColors(),
    system = useSourceSystemFont();
  const Scroll = portrait ? GestureScrollView : ScrollView;
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <SheetField
            search
            dense
            value={state.filter}
            onChangeText={state.setFilter}
            placeholder="标题或集号"
          />
        </View>
        {state.showSegments ? (
          <View style={{ width: 126 }}>
            <SheetField
              dense
              value={state.jump}
              onChangeText={state.setJump}
              placeholder="集号"
              keyboardType="number-pad"
              returnKeyType="go"
              onSubmitEditing={state.jumpToEpisode}
              jump={state.jumpToEpisode}
            />
          </View>
        ) : null}
      </View>
      {state.showSegments ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: 32,
            marginTop: 10,
          }}
        >
          <FlutterText
            sourceSystemFont={system}
            variant="labelMedium"
            style={{ color: palette.text, marginRight: 10 }}
          >
            集数
          </FlutterText>
          <Scroll
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            <SheetChip
              label="全部"
              selected={state.segmentStart === null}
              onPress={() => state.selectSegment(null)}
            />
            {Array.from(
              { length: Math.ceil(state.episodes.length / 100) },
              (_, index) => (
                <SheetChip
                  key={index}
                  label={`${index * 100 + 1}-${Math.min((index + 1) * 100, state.episodes.length)}`}
                  selected={state.segmentStart === index * 100 + 1}
                  onPress={() => state.selectSegment(index * 100 + 1)}
                />
              ),
            )}
          </Scroll>
        </View>
      ) : null}
      <FlutterText
        sourceSystemFont={system}
        variant="bodySmall"
        style={{ marginTop: 8, color: palette.text }}
      >
        {state.visibleEpisodes.length === state.episodes.length
          ? `共 ${state.episodes.length} 集`
          : `显示 ${state.visibleEpisodes.length} 集，共 ${state.episodes.length} 集`}
      </FlutterText>
    </View>
  );
}
function AnimeResultSeparator() {
  return <View style={{ height: SOURCE_SPLIT_ROW_GAP }} />;
}

function EpisodeList({
  state,
  width,
  portrait,
}: {
  state: ReturnType<typeof useDanmakuSourceSheet>;
  width: number;
  portrait: boolean;
}) {
  const Scroll = portrait ? GestureScrollView : ScrollView;
  const List = portrait
    ? GestureFlatList<DanmakuEpisode>
    : FlatList<DanmakuEpisode>;
  const list = useRef<Pick<FlatList<DanmakuEpisode>, 'scrollToOffset'> | null>(
      null,
    ),
    extent = useRef({ offset: state.episodeRestore.offset });
  const [viewport, setViewport] = useState<{
    owner: NonNullable<typeof list.current>;
    height: number;
  } | null>(null);
  const contentHeight = state.visibleEpisodes.length * 64 + 28;
  const initialOffset = useRef({ x: 0, y: state.episodeRestore.offset }).current;
  const bindList = useCallback((node: FlatList<DanmakuEpisode> | null) => {
    if (node && node !== list.current) extent.current.offset = initialOffset.y;
    list.current = node;
  }, [initialOffset]);
  const animationFrame = useRef<number | undefined>(undefined);
  const handledRequest = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (
      !state.scrollRequest ||
      state.scrollRequest.id === handledRequest.current ||
      !viewport ||
      viewport.owner !== list.current ||
      viewport.height <= 0
    ) return;
    let frame: number | undefined, start: number | undefined;
    let active = true;
    const maxOffset = Math.max(0, contentHeight - viewport.height);
    const request = state.scrollRequest,
      targetList = viewport.owner,
      from = Math.max(0, Math.min(extent.current.offset, maxOffset)),
      target = Math.min(request.offset, maxOffset);
    const tick = (timestamp: number) => {
      if (!active || handledRequest.current === request.id || list.current !== targetList)
        return;
      start ??= timestamp;
      const progress = request.animated
        ? Math.min(1, (timestamp - start) / 300)
        : 1;
      const offset =
        from + (target - from) * cubic(progress, 0.215, 0.61, 0.355, 1);
      extent.current.offset = offset;
      targetList.scrollToOffset({ offset, animated: false });
      if (progress < 1)
        animationFrame.current = frame = requestAnimationFrame(tick);
      else handledRequest.current = request.id;
    };
    animationFrame.current = frame = requestAnimationFrame(tick);
    return () => {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [state.scrollRequest, contentHeight, viewport]);
  if (!state.visibleEpisodes.length)
    return (
      <Scroll contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <SourceState compact icon="filterListOff" title="未找到分集" />
      </Scroll>
    );
  return (
    <List
      ref={bindList}
      data={state.visibleEpisodes}
      contentOffset={initialOffset.y > 0 ? initialOffset : undefined}
      initialScrollIndex={initialOffset.y > 0
        ? Math.min(state.visibleEpisodes.length - 1, Math.floor(initialOffset.y / 64))
        : undefined}
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={() => {
        handledRequest.current = state.scrollRequest?.id;
        if (animationFrame.current !== undefined)
          cancelAnimationFrame(animationFrame.current);
      }}
      onLayout={event => {
        const owner = list.current;
        const { height } = event.nativeEvent.layout;
        if (!owner) return;
        setViewport(previous =>
          previous?.owner === owner && previous.height === height
            ? previous
            : { owner, height },
        );
      }}
      onScroll={event => {
        extent.current.offset = event.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
      getItemLayout={(_data, index) => ({
        length: 64,
        offset: index * 64,
        index,
      })}
      keyExtractor={episode => String(episode.episodeId)}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 20,
      }}
      renderItem={({ item, index }) => (
        <DanmakuSourceRow
          episode
          width={width}
          first={index === 0}
          last={index === state.visibleEpisodes.length - 1}
          title={item.episodeTitle}
          onPress={() => void state.selectEpisode(item, extent.current.offset)}
        />
      )}
    />
  );
}
