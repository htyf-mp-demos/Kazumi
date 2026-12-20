import { sourceSheetRouteBounds } from '@/utils/source-sheet-motion';
import { useCallback, useEffect, useLayoutEffect, useRef, type PropsWithChildren } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetBackdropProps,
  type BottomSheetBackgroundProps,
} from '@gorhom/bottom-sheet';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SourceIconButton } from '@/components/SourceIconButton';
import { FlutterText } from '@/components/FlutterText';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useThemeColors } from '@/theme/colors';

/** Source route 250/200ms and its separate 200pt entrance spring are independent. */
export function SourcePickerSheet(
  props: PropsWithChildren<{
    visible: boolean;
    active?: boolean;
    description: string;
    onClose: () => void;
  }>,
) {
  return (
    <SourceAdaptiveSheet
      {...props}
      title="播放来源"
      heightFactor={0.88}
      compactHeader
    />
  );
}
export { sourceSheetSize } from '@/utils/source-sheet-motion';
export function SourceAdaptiveSheet({
  visible,
  active = visible,
  description,
  title,
  heightFactor = 0.75,
  compactHeader = false,
  snapHeights,
  initialSnap = 0,
  showHeader = true,
  onDismissed,
  onClosing,
  onClose,
  children,
}: PropsWithChildren<{
  visible: boolean;
  active?: boolean;
  description?: string;
  title: string;
  heightFactor?: number;
  compactHeader?: boolean;
  snapHeights?: number[];
  initialSnap?: number;
  showHeader?: boolean;
  onDismissed?: () => void;
  /** Root route begins its reverse together with the native sheet. */
  onClosing?: () => void;
  onClose: () => void;
}>) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const closingRef = useRef(onClosing),
    reducedRef = useRef(reduced);
  closingRef.current = onClosing;
  reducedRef.current = reduced;
  const sheet = useRef<BottomSheetModal>(null),
    presented = useRef(false),
    closingNative = useRef(false),
    closeRequested = useRef(false),
    nativeStarted = useRef(false),
    dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets();
  const entrance = useSharedValue(0),
    currentSnap = useSharedValue(initialSnap),
    settled = useSharedValue(false),
    mounted = useRef(false),
    visibleRef = useRef(visible),
    activeRef = useRef(active);
  visibleRef.current = visible;
  activeRef.current = active;
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { width, left, maxHeight } = sourceSheetRouteBounds(
    dimensions,
    safe,
    heightFactor,
  );
  const requestClosing = useCallback(() => {
    if (closeRequested.current) return;
    closeRequested.current = true;
    if (visibleRef.current) closingRef.current?.();
  }, []);
  const close = useCallback(() => {
    if (!mounted.current) return;
    requestClosing();
    if (closingNative.current) return;
    if (!nativeStarted.current) return;
    closingNative.current = true;
    sheet.current?.dismiss({
      duration: reducedRef.current ? 0 : 200,
      easing: Easing.bezier(0, 0, 0.2, 1),
    });
  }, [requestClosing]);
  const closeFromInteraction = useCallback(() => {
    if (activeRef.current && visibleRef.current) close();
  }, [close]);
  useEffect(() => {
    if (visible) {
      closingNative.current = false;
      closeRequested.current = false;
      nativeStarted.current = false;
      presented.current = true;
      sheet.current?.present();
    } else if (presented.current) close();
  }, [visible, close]);
  useEffect(() => {
    if (!visible || !active) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        closeFromInteraction();
        return true;
      },
    );
    return () => subscription.remove();
  }, [active, closeFromInteraction, visible]);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => {
      const scrim = (
        <BottomSheetBackdrop
          {...props}
          opacity={0.54}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          accessible={false}
          pressBehavior="none"
        >
          {active ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="纱罩"
              accessibilityHint="关闭"
              onPress={closeFromInteraction}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </BottomSheetBackdrop>
      );
      // The library's backdrop remains touchable at an open snap even when
      // pressBehavior is "none". Keep it drawn under the covering route.
      return active ? scrim : (
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {scrim}
        </View>
      );
    },
    [active, closeFromInteraction],
  );
  const background = useCallback(
    (props: BottomSheetBackgroundProps) => (
      <SourceSheetBackground {...props} entrance={entrance} />
    ),
    [entrance],
  );
  const handle = useCallback(
    () => (
      <SourceSheetHandle
        active={active}
        entrance={entrance}
        onClose={closeFromInteraction}
      />
    ),
    [active, closeFromInteraction, entrance],
  );
  return (
    <BottomSheetModal
      ref={sheet}
      accessible={false}
      snapPoints={snapHeights ?? [maxHeight]}
      index={initialSnap}
      animatedIndex={currentSnap}
      onChange={index => {
        if (!mounted.current) return;
        if (index >= 0) {
          nativeStarted.current = true;
          settled.value = true;
          // present() mounts on a later frame. A dismissal requested before
          // that mount must be delivered once the native surface exists.
          if (closeRequested.current) close();
        }
      }}
      onAnimate={(_fromIndex, toIndex) => {
        if (!mounted.current) return;
        nativeStarted.current = true;
        if (toIndex === -1) {
          closingNative.current = true;
          requestClosing();
        } else if (closeRequested.current) close();
      }}
      enableDynamicSizing={false}
      enablePanDownToClose={active}
      enableHandlePanningGesture={active}
      enableContentPanningGesture={active}
      activeOffsetY={[-18, 18]}
      failOffsetX={[-18, 18]}
      enableOverDrag={false}
      topInset={safe.top}
      containerStyle={{
        marginLeft: left,
        marginRight: dimensions.width - left - width,
      }}
      animationConfigs={{
        duration: reduced ? 0 : 250,
        easing: Easing.bezier(0, 0, 0.2, 1),
      }}
      backdropComponent={backdrop}
      backgroundComponent={background}
      handleComponent={handle}
      onDismiss={() => {
        if (!mounted.current || !presented.current) return;
        presented.current = false;
        closingNative.current = false;
        closeRequested.current = false;
        nativeStarted.current = false;
        settled.value = false;
        onDismissed?.();
        if (visibleRef.current) onClose();
      }}
    >
      <SourceSheetContent
        active={active}
        onClose={closeFromInteraction}
        entrance={entrance}
        reduced={reduced}
        snapHeights={snapHeights}
        currentSnap={currentSnap}
        initialSnap={initialSnap}
        settled={settled}
      >
        {showHeader ? (
          <View
            style={{
              paddingHorizontal: 24,
              paddingBottom: compactHeader ? 8 : 16,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <FlutterText
                variant="titleLarge"
                accessibilityRole="header"
                style={{ flex: 1, fontWeight: '700', color: colors.text }}
              >
                {title}
              </FlutterText>
              <View style={{ marginLeft: 12 }}>
                <SourceIconButton
                  label="关闭"
                  icon="close"
                  onPress={closeFromInteraction}
                  disabled={!active}
                />
              </View>
            </View>
            {description !== undefined ? (
              <FlutterText
                variant="bodyMedium"
                style={{ color: colors.textSecondary, marginTop: 4 }}
              >
                {description}
              </FlutterText>
            ) : null}
          </View>
        ) : null}
        <View style={{ flex: 1, paddingBottom: safe.bottom }}>{children}</View>
      </SourceSheetContent>
    </BottomSheetModal>
  );
}
function useEntranceStyle(entrance: SharedValue<number>) {
  return useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - entrance.value) * 200 }],
    opacity: Math.max(0, Math.min(1, entrance.value)),
  }));
}
function SourceSheetContent({
  active,
  onClose,
  entrance,
  reduced,
  snapHeights,
  currentSnap,
  initialSnap = 0,
  settled,
  children,
}: PropsWithChildren<{
  active: boolean;
  onClose: () => void;
  entrance: SharedValue<number>;
  reduced: boolean;
  snapHeights?: number[];
  currentSnap: SharedValue<number>;
  initialSnap?: number;
  settled: SharedValue<boolean>;
}>) {
  const motion = useEntranceStyle(entrance);
  const entranceStarted = useRef(false);
  const contentSize = useAnimatedStyle(() => {
    if (!snapHeights?.length) return {};
    const height = !settled.value
      ? snapHeights[initialSnap]
      : snapHeights.length === 1
        ? snapHeights[0]
        : interpolate(
            Math.max(0, currentSnap.value),
            snapHeights.map((_value, index) => index),
            snapHeights,
            'clamp',
          );
    return { flex: 0, height: Math.max(0, height - 48) };
  });
  useEffect(() => {
    if (reduced) {
      entranceStarted.current = true;
      entrance.value = 1;
      return;
    }
    if (entranceStarted.current) return;
    entrance.value = 0;
    const frame = requestAnimationFrame(() => {
      entranceStarted.current = true;
      entrance.value = withSpring(1, {
        mass: 1,
        stiffness: 380,
        damping: 2 * 0.8 * Math.sqrt(380),
        overshootClamping: false,
        reduceMotion: ReduceMotion.Never,
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimation(entrance);
    };
  }, [entrance, reduced]);
  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      onAccessibilityEscape={active ? onClose : undefined}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[{ flex: 1 }, motion, contentSize]}
    >
      {children}
    </Animated.View>
  );
}
function SourceSheetBackground({
  style,
  entrance,
}: BottomSheetBackgroundProps & { entrance: SharedValue<number> }) {
  const colors = useThemeColors();
  const motion = useEntranceStyle(entrance);
  return (
    <View pointerEvents="none" accessible={false} style={style}>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: -400,
          height: 450,
          backgroundColor: colors.background,
        }}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.background,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          },
          motion,
        ]}
      />
    </View>
  );
}
function SourceSheetHandle({
  active,
  entrance,
  onClose,
}: {
  active: boolean;
  entrance: SharedValue<number>;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  const motion = useEntranceStyle(entrance);
  return (
    <Animated.View
      accessible={active}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      accessibilityLabel="关闭"
      accessibilityActions={active ? [{ name: 'dismiss', label: '关闭' }] : []}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'dismiss') onClose();
      }}
      onAccessibilityEscape={onClose}
      style={[
        { height: 48, paddingVertical: 22, alignItems: 'center' },
        motion,
      ]}
    >
      <View
        style={{
          width: 32,
          height: 4,
          borderRadius: 2,
          backgroundColor: colors.textSecondary,
        }}
      />
    </Animated.View>
  );
}
