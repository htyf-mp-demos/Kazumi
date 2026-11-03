import { showSourceMessage } from '@/services/source-toast';
import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewProps,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchIconButton } from '@/components/SearchWidgets';
import { FlutterText as Text } from '@/components/FlutterText';
import { TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import {
  ImageSearchButton,
  ImageSourceSelector,
  ImageUrlField,
  TraceFrame,
  ImageSearchEmblem,
  ScreenshotTip,
  ImageSearchResults,
} from '@/components/ImageSearchWidgets';
import {
  SourceImageSearchSession,
  type ImageSearchState,
} from '@/services/source-image-search-session';
import { pickTraceImage, searchTrace } from '@/services/trace-search';
import {
  imageSearchLayout,
  traceSortedResults,
} from '@/utils/source-image-search';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cubic } from '@/theme/source-motion';
import { colors, useThemeColors } from '@/theme/colors';
import type { RootStackParamList } from '@/navigation/types';
let imageSearchResultId = 0;
const initialState: ImageSearchState = {
  useUrl: false,
  url: '',
  previewUrl: '',
  image: null,
  inputError: null,
  picking: false,
  searching: false,
  results: [],
  error: '',
};
type ScrollPane = 'page' | 'source' | 'result';
/** Flutter's three ScrollControllers/PageStorageKeys survive layout branches.
 * RN contentOffset restores the last offset when its native view is remounted.
 * Freeze that initial prop for this mount so unrelated state changes cannot
 * write an old offset back into an active drag. */
const ImageSearchScroll = forwardRef<
  ScrollView,
  ScrollViewProps & {
    pane: ScrollPane;
    offsets: React.RefObject<Record<ScrollPane, number>>;
  }
>(function ImageSearchScroll({ pane, offsets, ...props }, ref) {
  const initialOffset = useRef({ x: 0, y: offsets.current[pane] });
  return (
    <ScrollView {...props} ref={ref} contentOffset={initialOffset.current} />
  );
});

/** Canonical ImageSearchPage. Original bytes stay local until recognition.
 * Source compact page/split source-result panes, selection/preview lifecycle,
 * result return and Source messages replace the earlier generic form.
 * Native picker/upload/keyboard/layout/ink/scrollbar acceptance remains open. */
export function ImageSearchScreen() {
  useThemeColors();
  const dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    reduced = useReducedMotion();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    route = useRoute<RouteProp<RootStackParamList, 'ImageSearch'>>();
  const [state, setState] = useState(initialState),
    [help, setHelp] = useState(false);
  const [window, setWindow] = useState({
    width: dimensions.width,
    height: dimensions.height,
  });
  const [bounds, setBounds] = useState({
    width: dimensions.width,
    height: Math.max(0, dimensions.height - 56 - safe.top - safe.bottom),
  });
  const [keyboard, setKeyboard] = useState(false),
    [keyboardOffset, setKeyboardOffset] = useState(0);
  const input = useRef<TextInput>(null),
    fieldTapRegion = useRef<View>(null),
    keyboardView = useRef<View>(null),
    pageScroll = useRef<ScrollView>(null),
    sourceScroll = useRef<ScrollView>(null),
    resultScroll = useRef<ScrollView>(null);
  const [sourceHeight, setSourceHeight] = useState(0);
  const session = useRef<SourceImageSearchSession | null>(null),
    revealRef = useRef<() => void>(() => {}),
    live = useRef(true);
  const initialize = () => {
    session.current = new SourceImageSearchSession({
      pick: pickTraceImage,
      request: searchTrace,
      clipboard: Clipboard.getString,
      publish: setState,
      focusUrl: () => input.current?.focus(),
      blur: () => {
        input.current?.blur();
        Keyboard.dismiss();
      },
      reveal: () => revealRef.current(),
    });
  };
  if (!session.current) initialize();
  useEffect(() => {
    live.current = true;
    if (!session.current) initialize();
    const show = Keyboard.addListener('keyboardDidShow', () =>
        setKeyboard(true),
      ),
      hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      live.current = false;
      session.current?.dispose();
      session.current = null;
      show.remove();
      hide.remove();
    };
    // The session reads stable refs and retains Source route-local state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const results = useMemo(
    () => traceSortedResults(state.results),
    [state.results],
  );
  const showResults = state.searching || results.length > 0 || !!state.error;
  const layout = imageSearchLayout(
    bounds.width,
    bounds.height,
    window.width,
    window.height,
    dimensions.fontScale * 16,
    showResults,
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const busy = state.searching || state.picking,
    hasImage = session.current?.hasImage() ?? false;
  const selecting = !state.useUrl && !state.image;
  const offsets = useRef({ page: 0, source: 0, result: 0 }),
    pageMetrics = useRef({ viewport: 0, content: 0 }),
    resultTop = useRef<number | null>(null);
  const pendingReveal = useRef(false),
    scheduled = useRef<number | null>(null),
    target = useRef<'page' | 'result'>('page');
  const scrollMotion = useRef(new Animated.Value(0)).current;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  useEffect(() => {
    const listener = scrollMotion.addListener(({ value }) => {
      const view =
        target.current === 'page' ? pageScroll.current : resultScroll.current;
      view?.scrollTo({ y: value, animated: false });
    });
    return () => {
      scrollMotion.stopAnimation();
      scrollMotion.removeListener(listener);
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    };
  }, [scrollMotion]);
  const revealNow = useCallback(() => {
    if (!pendingReveal.current) return;
    const split = layoutRef.current.split;
    if (
      split
        ? !resultScroll.current
        : resultTop.current === null ||
          !pageScroll.current ||
          pageMetrics.current.content === 0
    )
      return;
    const destination = split
      ? 0
      : Math.min(
          resultTop.current!,
          Math.max(
            0,
            pageMetrics.current.content - pageMetrics.current.viewport,
          ),
        );
    pendingReveal.current = false;
    target.current = split ? 'result' : 'page';
    scrollMotion.stopAnimation();
    scrollMotion.setValue(offsets.current[target.current]);
    Animated.timing(scrollMotion, {
      toValue: destination,
      duration: reducedRef.current ? 0 : 300,
      easing: t => cubic(t, 0.215, 0.61, 0.355, 1),
      useNativeDriver: false,
    }).start();
  }, [scrollMotion]);
  revealRef.current = () => {
    if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    scheduled.current = requestAnimationFrame(() => {
      scheduled.current = null;
      pendingReveal.current = true;
      revealNow();
    });
  };
  const scrollStarted = (compact: boolean) => {
    scrollMotion.stopAnimation();
    session.current?.userScroll();
    if (compact) {
      input.current?.blur();
      Keyboard.dismiss();
    }
  };
  const select = (title: string) => {
    if (route.params?.returnToSearch)
      nav.popTo('Search', {
        keyword: title,
        query: undefined,
        tag: undefined,
        imageSearchResultId: ++imageSearchResultId,
      });
    else nav.navigate('Search', { keyword: title });
  };
  const openExternal = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      if (live.current) showSourceMessage('暂时无法打开链接，请稍后再试');
    }
  };
  const action = (
    <ImageSearchButton
      primary
      minimumHeight={56}
      busy={busy}
      disabled={busy || (!selecting && !hasImage)}
      label={
        state.searching
          ? '正在识别'
          : state.picking
            ? '正在读取图片'
            : selecting
              ? '选择截图'
              : state.useUrl
                ? '开始识别'
                : '识别这张截图'
      }
      icon={hasImage ? 'imageSearch' : 'addPhotoOutline'}
      onPress={() =>
        void (selecting ? session.current?.pick() : session.current?.search())
      }
    />
  );
  const preview = state.useUrl ? state.previewUrl : state.image?.uri;
  const source = (
    <View
      onLayout={e => setSourceHeight(e.nativeEvent.layout.height)}
      testID="image-search-source-form"
    >
      <Text
        variant={showResults || layout.short ? 'headlineSmall' : 'displaySmall'}
        accessibilityRole="header"
        style={{ fontWeight: '700', color: colors.text }}
      >
        {showResults
          ? '搜索图片'
          : layout.short
            ? '用截图找到番名'
            : '这一幕，\n出自哪部番？'}
      </Text>
      {!showResults && !layout.short ? (
        <Text
          variant="bodyLarge"
          style={{ marginTop: 8, color: colors.textSecondary }}
        >
          用一张截图，找到番名与出现的集数。
        </Text>
      ) : null}
      <View style={{ marginTop: layout.short ? 12 : 24 }}>
        <ImageSourceSelector
          useUrl={state.useUrl}
          enabled={!busy}
          onChange={value => session.current?.changeSource(value)}
        />
      </View>
      <View key="image-input" style={{ marginTop: 16 }}>
        {state.useUrl ? (
          <ImageUrlField
            value={state.url}
            busy={busy}
            inputRef={input}
            tapRegionRef={fieldTapRegion}
            onChange={value => session.current?.changeUrl(value)}
            onSubmit={() => void session.current?.search()}
            onPaste={() => void session.current?.paste()}
          />
        ) : null}
        {preview ? (
          <View style={{ marginTop: state.useUrl ? 16 : 0 }}>
            <TraceFrame
              key={`${state.useUrl}:${preview}`}
              uri={preview}
              local={!state.useUrl}
              height={layout.short ? 136 : 208}
              preview
              label="待识别的完整截图"
            />
          </View>
        ) : !state.useUrl ? (
          <View
            style={{
              paddingHorizontal: 16,
              paddingVertical: layout.short ? 12 : 24,
              flexDirection: layout.short ? 'row' : 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <ImageSearchEmblem size={layout.short ? 48 : 72} />
            <Text
              variant="titleMedium"
              style={{
                color: colors.textSecondary,
                textAlign: layout.short ? 'left' : 'center',
                flex: layout.short ? 1 : undefined,
              }}
            >
              截图预览
            </Text>
          </View>
        ) : null}
        {!state.useUrl ? (
          state.image ? (
            <View
              style={{
                marginTop: 8,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Text
                variant="bodySmall"
                numberOfLines={1}
                style={{ flex: 1, color: colors.textSecondary }}
              >
                {state.image.name}
              </Text>
              <ImageSearchButton
                text
                label="更换截图"
                icon="swap"
                disabled={busy}
                onPress={() => void session.current?.pick()}
              />
            </View>
          ) : (
            <Text
              variant="bodySmall"
              style={{
                marginTop: 8,
                textAlign: 'center',
                color: colors.textSecondary,
              }}
            >
              JPG、PNG、WebP · 最大 25 MB
            </Text>
          )
        ) : null}
      </View>
      {state.inputError ? (
        <Text
          variant="bodyMedium"
          accessibilityLiveRegion="polite"
          style={{ marginTop: 12, color: colors.danger }}
        >
          {state.inputError}
        </Text>
      ) : null}
      <View key="image-primary" style={{ marginTop: 16 }}>
        {!layout.pinAction ? action : null}
      </View>
      <Text
        variant="bodySmall"
        style={{
          marginTop: 12,
          color: colors.textSecondary,
          textAlign: 'center',
        }}
      >
        由 trace.moe 识别动画截图
      </Text>
      {!showResults && !layout.short ? (
        <View style={{ marginTop: 24 }}>
          <ScreenshotTip />
        </View>
      ) : null}
    </View>
  );
  const resultContent = (
    <ImageSearchResults
      results={results}
      searching={state.searching}
      error={state.error}
      onRetry={hasImage ? () => void session.current?.search() : undefined}
      onSelect={select}
      onPreview={url => void openExternal(url)}
    />
  );
  const paneHeight = Math.max(0, bounds.height - 16);
  return (
    <View
      testID="image-search-window"
      onStartShouldSetResponderCapture={event => {
        const field = fieldTapRegion.current,
          current = input.current;
        if (field && current?.isFocused()) {
          const { pageX: x, pageY: y } = event.nativeEvent;
          field.measure((_x, _y, width, height, left, top) => {
            if (
              input.current !== current ||
              !current.isFocused() ||
              width <= 0 ||
              height <= 0 ||
              ![x, y, left, top, width, height].every(Number.isFinite)
            )
              return;
            if (x < left || x >= left + width || y < top || y >= top + height) {
              current.blur();
              Keyboard.dismiss();
            }
          });
        }
        return false;
      }}
      style={{ flex: 1, backgroundColor: colors.background }}
      onLayout={e => setWindow(e.nativeEvent.layout)}
    >
      <ScreenHeader
        title=""
        titleContent={<View accessible={false} />}
        titleContentWidth={0}
        showBack
        backgroundColor={colors.background}
        actionInset={0}
        right={
          <SearchIconButton
            label="搜图小贴士"
            icon="helpOutlineRounded"
            onPress={() => setHelp(true)}
          />
        }
      />
      <View
        ref={keyboardView}
        style={{ flex: 1 }}
        onLayout={() =>
          keyboardView.current?.measureInWindow((_x, y) => setKeyboardOffset(y))
        }
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={keyboardOffset}
        >
          <View
            style={{
              flex: 1,
              paddingLeft: safe.left,
              paddingRight: safe.right,
              paddingBottom: keyboard ? 0 : safe.bottom,
            }}
          >
            <View
              testID="image-search-body"
              style={{ flex: 1 }}
              onLayout={e => setBounds(e.nativeEvent.layout)}
            >
              {layout.split ? (
                <View
                  testID="image-search-split"
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'center',
                    gap: 24,
                    paddingLeft: layout.inset,
                    paddingRight: showResults ? 0 : layout.inset,
                    paddingBottom: 16,
                  }}
                >
                  <View
                    style={{
                      width: layout.sourceWidth,
                      height: layout.pinAction
                        ? paneHeight
                        : Math.min(paneHeight, sourceHeight || paneHeight),
                    }}
                  >
                    <ImageSearchScroll
                      ref={sourceScroll}
                      pane="source"
                      offsets={offsets}
                      testID="image-search-source-scroll"
                      showsVerticalScrollIndicator
                      alwaysBounceVertical={false}
                      keyboardShouldPersistTaps="handled"
                      style={{ flex: 1 }}
                      contentContainerStyle={{
                        paddingBottom: layout.pinAction ? 16 : 0,
                      }}
                      onScroll={e => {
                        offsets.current.source = e.nativeEvent.contentOffset.y;
                      }}
                      scrollEventThrottle={16}
                      onScrollBeginDrag={() => scrollStarted(false)}
                    >
                      {source}
                    </ImageSearchScroll>
                    {layout.pinAction ? (
                      <View testID="image-search-pinned-action">{action}</View>
                    ) : null}
                  </View>
                  {showResults ? (
                    <ImageSearchScroll
                      ref={resultScroll}
                      pane="result"
                      offsets={offsets}
                      testID="image-search-result-scroll"
                      style={{ flex: 1 }}
                      contentContainerStyle={{
                        paddingRight: layout.inset,
                        paddingBottom: 8,
                      }}
                      showsVerticalScrollIndicator
                      alwaysBounceVertical={false}
                      keyboardShouldPersistTaps="handled"
                      onLayout={revealNow}
                      onContentSizeChange={revealNow}
                      onScroll={e => {
                        offsets.current.result = e.nativeEvent.contentOffset.y;
                      }}
                      scrollEventThrottle={16}
                      onScrollBeginDrag={() => scrollStarted(false)}
                    >
                      {resultContent}
                    </ImageSearchScroll>
                  ) : null}
                </View>
              ) : (
                <ImageSearchScroll
                  ref={pageScroll}
                  pane="page"
                  offsets={offsets}
                  testID="image-search-page-scroll"
                  keyboardDismissMode="on-drag"
                  keyboardShouldPersistTaps="handled"
                  alwaysBounceVertical={false}
                  contentContainerStyle={{
                    paddingHorizontal: layout.padding,
                    paddingBottom: 24,
                    alignItems: 'center',
                  }}
                  onLayout={e => {
                    pageMetrics.current.viewport = e.nativeEvent.layout.height;
                    revealNow();
                  }}
                  onContentSizeChange={(_width, height) => {
                    pageMetrics.current.content = height;
                    revealNow();
                  }}
                  onScroll={e => {
                    offsets.current.page = e.nativeEvent.contentOffset.y;
                  }}
                  scrollEventThrottle={16}
                  onScrollBeginDrag={() => scrollStarted(true)}
                >
                  <View
                    style={{ width: '100%', maxWidth: layout.compactMaxWidth }}
                  >
                    {source}
                    {showResults ? (
                      <View
                        testID="image-search-results-anchor"
                        style={{ marginTop: 24 }}
                        onLayout={e => {
                          resultTop.current = e.nativeEvent.layout.y;
                          revealNow();
                        }}
                      >
                        {resultContent}
                      </View>
                    ) : null}
                  </View>
                </ImageSearchScroll>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
      {help ? (
        <PageOverlay>
          <TreeDialog
            visible
            title="让截图更容易被找到"
            icon="imageSearch"
            iconSize={24}
            inset={40}
            maximumWidth={560}
            standardActions
            sourceActionsPadding
            onClose={() => setHelp(false)}
            actions={
              <>
                <ImageSearchButton
                  text
                  minimumHeight={40}
                  label="访问 trace.moe"
                  onPress={() => void openExternal('https://trace.moe')}
                />
                <ImageSearchButton
                  minimumHeight={40}
                  label="知道了"
                  onPress={() => setHelp(false)}
                />
              </>
            }
          >
            <View style={{ gap: 16 }}>
              <Text variant="bodyMedium" style={{ color: colors.text }}>
                使用动画正片截图，保留原始比例。尽量避开黑边、字幕遮挡、水印与拼接画面。
              </Text>
              <Text variant="bodyMedium" style={{ color: colors.text }}>
                插画、漫画和经过大幅裁剪的图片通常无法匹配。相似度仅供参考，建议对照画面或预览片段确认。
              </Text>
              <Text variant="bodyMedium" style={{ color: colors.text }}>
                识别由 trace.moe
                提供。开始识别后，所选图片或图片链接会发送至该服务。
              </Text>
            </View>
          </TreeDialog>
        </PageOverlay>
      ) : null}
    </View>
  );
}
