import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  I18nManager,
  Keyboard,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import Motion, {
  cancelAnimation,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
  ReduceMotion,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  SafeAreaInsetsContext,
  SafeAreaFrameContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useMenuCapsule } from '@/hooks/useMenuCapsule';
import { useThemeColors } from '@/theme/colors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cubic } from '@/theme/source-motion';
import {
  sourceVideoPageLayout,
  sourceVideoSidePanelWidth,
} from '@/utils/source-player-panel';
const zeroInsets = { top: 0, bottom: 0, left: 0, right: 0 };
export type SourceVideoPageLayoutHandle = {
  toggleSidePanel: () => void;
  closeSidePanel: () => void;
};
type SideHandle = { toggle: () => void; close: () => void };
/** Original closed-by-default VideoSidePanel/SidePanelTransition. Animation and
 * measurement run in the current app tree; native focus/frames remain open. */
const SidePanel = forwardRef<
  SideHandle,
  {
    fullscreen: boolean;
    disabled: boolean;
    width: number;
    height: number;
    onOpened?: () => void;
    onClosed?: () => void;
    children: ReactNode;
  }
>(function SidePanel(
  { fullscreen, disabled, width, height, onOpened, onClosed, children },
  ref,
) {
  const palette = useThemeColors(),
    safe = useSafeAreaInsets(),
    reduce = useReducedMotion();
  const progress = useSharedValue(0),
    epoch = useSharedValue(0),
    alive = useSharedValue(true);
  const opening = useRef(false),
    mode = useRef(fullscreen),
    requests = useRef({ id: 0 }).current,
    jsAlive = useRef(true),
    [rendered, setRendered] = useState(false);
  const currentMode = mode.current === fullscreen;
  const dismiss = useCallback(
    (request: number) => {
      if (jsAlive.current && requests.id === request) setRendered(false);
    },
    [requests],
  );
  const animate = (target: 0 | 1) => {
    const immediate = disabled,
      scale = reduce ? 0.05 : 1,
      request = ++requests.id;
    runOnUI((to: number, off: boolean, factor: number, request: number) => {
      'worklet';
      epoch.value = request;
      cancelAnimation(progress);
      if (off) {
        progress.value = to;
        if (to === 0) runOnJS(dismiss)(request);
        return;
      }
      progress.value = withTiming(
        to,
        {
          duration:
            (Math.round(120000 * Math.abs(to - progress.value)) / 1000) *
            factor,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        },
        finished => {
          if (finished && to === 0 && alive.value && epoch.value === request)
            runOnJS(dismiss)(request);
        },
      );
    })(target, immediate, scale, request);
  };
  const close = () => {
    if (!jsAlive.current || mode.current !== fullscreen) return;
    opening.current = false;
    animate(0);
    onClosed?.();
  };
  const toggle = () => {
    if (!jsAlive.current || mode.current !== fullscreen) return;
    if (opening.current) {
      close();
      return;
    }
    opening.current = true;
    setRendered(true);
    animate(1);
    onOpened?.();
  };
  useImperativeHandle(ref, () => ({ toggle, close }));
  useLayoutEffect(() => {
    if (mode.current !== fullscreen) {
      mode.current = fullscreen;
      opening.current = false;
      requests.id++;
      epoch.value++;
      cancelAnimation(progress);
      progress.value = 0;
      setRendered(false);
    }
  }, [fullscreen, progress, epoch, requests]);
  useEffect(() => {
    jsAlive.current = true;
    alive.value = true;
    return () => {
      jsAlive.current = false;
      requests.id++;
      alive.value = false;
      epoch.value++;
      cancelAnimation(progress);
    };
  }, [alive, epoch, progress, requests]);
  const panelWidth = sourceVideoSidePanelWidth(width);
  const capsule = useMenuCapsule(rendered && currentMode ? requests : null, {
    width, height,
  });
  // PlayerContentTabs begins 12 points below the panel edge. Leave an
  // additional 8 points below the capsule without narrowing the pager.
  const overlapsPanel = capsule && (I18nManager.isRTL
    ? capsule.left < panelWidth && capsule.right > safe.right
    : capsule.right > width - panelWidth && capsule.left < width - safe.right);
  const tabInset = overlapsPanel ? Math.max(0, capsule.bottom + 8 - 12) : 0;
  const scrim = useAnimatedStyle(() => ({
    opacity: cubic(progress.value, 0.42, 0, 1, 1),
  }));
  const panel = useAnimatedStyle(() => ({
    transform: [
      { translateX: panelWidth * (1 - cubic(progress.value, 0, 0, 0.58, 1)) },
    ],
  }));
  if (!rendered || !currentMode) return null;
  return (
    <View
      testID="source-video-side-panel"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      <Motion.View
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
          scrim,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭选集面板"
          onPress={close}
          style={{ flex: 1 }}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="video-side-scrim" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#000" stopOpacity={0.5} />
                <Stop offset="1" stopColor="#000" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#video-side-scrim)" />
          </Svg>
        </Pressable>
      </Motion.View>
      <Motion.View
        testID="source-video-side-content"
        style={[
          {
            position: 'absolute',
            right: 0,
            top: 0,
            width: panelWidth,
            height,
            backgroundColor: palette.surface,
            borderTopLeftRadius: I18nManager.isRTL ? 0 : 28,
            borderBottomLeftRadius: I18nManager.isRTL ? 0 : 28,
            borderTopRightRadius: I18nManager.isRTL ? 28 : 0,
            borderBottomRightRadius: I18nManager.isRTL ? 28 : 0,
            overflow: 'hidden',
            paddingTop: tabInset,
            paddingRight: safe.right,
            paddingBottom: safe.bottom,
          },
          panel,
        ]}
      >
        <SafeAreaInsetsContext.Provider value={zeroInsets}>
          {children}
        </SafeAreaInsetsContext.Provider>
      </Motion.View>
    </View>
  );
});
/** Exact Source fillsWindow expression; viewport measurements supersede the
 * initial native-window fallback. The same tab state lives in the active slot. */
export const SourceVideoPageLayout = forwardRef<
  SourceVideoPageLayoutHandle,
  {
    fullscreen: boolean;
    isPip?: boolean;
    disableAnimations: boolean;
    renderPlayer: (layout: {
      fillsWindow: boolean;
      hasSidePanel: boolean;
      playerWidth: number;
      playerOrigin?: { x: number; y: number };
    }) => ReactNode;
    retainPortraitTabs?: boolean;
    tabs: ReactNode | ((width: number, close?: () => void) => ReactNode);
    onOpened?: () => void;
    onClosed?: () => void;
  }
>(function SourceVideoPageLayout(
  {
    fullscreen,
    isPip = false,
    disableAnimations,
    renderPlayer,
    retainPortraitTabs = false,
    tabs,
    onOpened,
    onClosed,
  },
  ref,
) {
  const window = useWindowDimensions(),
    insets = useSafeAreaInsets(),
    insetFrame = useContext(SafeAreaFrameContext),
    palette = useThemeColors();
  const signature = `${window.width}:${window.height}`;
  const [measured, setMeasured] = useState<{
    signature: string;
    width: number;
    height: number;
  } | null>(null);
  const frame = measured?.signature === signature ? measured : window;
  const layout = sourceVideoPageLayout(
    frame.width,
    frame.height,
    fullscreen,
    isPip,
  );
  // Keep the measured FlatList window intact during a round trip through
  // fullscreen. Once the side panel opens it owns the reading position.
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  const portraitVisible = !layout.fillsWindow;
  // Dimensions can switch to portrait before the safe-area provider. Do not
  // resize the pager using the previous landscape notch insets.
  const [portraitSafe, setPortraitSafe] = useState<typeof insets | null>(null);
  const staleInsets = portraitVisible && !!insetFrame && insetFrame.width > insetFrame.height;
  const safe = staleInsets && portraitSafe ? portraitSafe : insets;
  useLayoutEffect(() => {
    if (portraitVisible && !staleInsets) setPortraitSafe(old =>
      old && old.top === insets.top && old.bottom === insets.bottom &&
      old.left === insets.left && old.right === insets.right ? old : insets);
  }, [portraitVisible, staleInsets, insets]);
  const measuring = useRef(portraitVisible);
  useLayoutEffect(() => {
    measuring.current = portraitVisible;
  }, [portraitVisible]);
  const retained = !portraitVisible && retainPortraitTabs && !isPip ? viewport : null;
  const side = useRef<SideHandle>(null);
  useImperativeHandle(ref, () => ({
    toggleSidePanel: () => side.current?.toggle(),
    closeSidePanel: () => side.current?.close(),
  }));
  return (
    <View
      testID="source-video-page-layout"
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) setMeasured({ signature, width, height });
      }}
      style={{
        flex: 1,
        backgroundColor: palette.background,
        paddingTop: layout.fillsWindow ? 0 : safe.top,
        paddingBottom: layout.fillsWindow ? 0 : safe.bottom,
        paddingLeft: layout.fillsWindow ? 0 : safe.left,
        paddingRight: layout.fillsWindow ? 0 : safe.right,
      }}
    >
      <View style={{ flex: 1 }}>
        <View
          testID="source-video-player-slot"
          style={
            layout.fillsWindow
              ? { flex: 1, width: '100%' }
              : { width: '100%', aspectRatio: 16 / 9 }
          }
        >
          {/* Keep the same player subtree across fullscreen and rotation.
              Replacing a provider with its child remounts the native video and
              discards the active playback position and pause state. */}
          <SafeAreaInsetsContext.Provider
            value={layout.fillsWindow ? safe : zeroInsets}
          >
            {renderPlayer({
              ...layout,
              // Use this frame immediately, before the native video reports its new size.
              playerWidth: layout.fillsWindow
                ? frame.width
                : Math.max(1, frame.width - safe.left - safe.right),
              playerOrigin: layout.fillsWindow ? undefined : { x: safe.left, y: safe.top },
            })}
          </SafeAreaInsetsContext.Provider>
        </View>
        {portraitVisible || retained ? (
          <View
            testID="portrait-video-tabs"
            pointerEvents={retained ? 'none' : 'auto'}
            accessibilityElementsHidden={!!retained}
            importantForAccessibility={retained ? 'no-hide-descendants' : 'auto'}
            onLayout={portraitVisible ? event => {
              const { width, height } = event.nativeEvent.layout;
              if (!measuring.current || width <= 0 || height <= 0) return;
              setViewport(old => old?.width === width && old.height === height
                ? old : { width, height });
            } : undefined}
            style={retained ? { position: 'absolute', opacity: 0, ...retained } : { flex: 1 }}
          >
            <SafeAreaInsetsContext.Provider value={zeroInsets}>
              {typeof tabs === 'function'
                ? tabs(retained?.width ?? Math.max(1, frame.width - safe.left - safe.right))
                : tabs}
            </SafeAreaInsetsContext.Provider>
          </View>
        ) : null}
        {layout.hasSidePanel ? (
          <SidePanel
            ref={side}
            fullscreen={fullscreen}
            disabled={disableAnimations}
            width={frame.width}
            height={frame.height}
            onOpened={() => {
              setViewport(null);
              onOpened?.();
            }}
            onClosed={onClosed ?? Keyboard.dismiss}
          >
            {typeof tabs === 'function'
              ? tabs(Math.max(1, sourceVideoSidePanelWidth(frame.width) - safe.right), () => side.current?.close())
              : tabs}
          </SidePanel>
        ) : null}
      </View>
    </View>
  );
});
