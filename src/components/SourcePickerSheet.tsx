import { useCallback, useEffect, useRef, type PropsWithChildren } from 'react';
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
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, useThemeColors } from '@/theme/colors';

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
export function sourceSheetSize(
  width: number,
  height: number,
  factor = 0.75,
  compactLandscapeFactor = 0.9,
) {
  return {
    width: width < 600 && width <= height ? width : Math.min(width * 0.72, 640),
    height:
      height *
      (width > height && height < 600 ? compactLandscapeFactor : factor),
  };
}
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
  useThemeColors();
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
    visibleRef = useRef(visible);
  visibleRef.current = visible;
  const { width, height } = sourceSheetSize(
    dimensions.width,
    dimensions.height,
    heightFactor,
  );
  const close = useCallback(() => {
    const firstRequest = !closeRequested.current;
    closeRequested.current = true;
    if (firstRequest && visibleRef.current) closingRef.current?.();
    if (closingNative.current) return;
    if (!nativeStarted.current) return;
    closingNative.current = true;
    sheet.current?.dismiss({
      duration: reducedRef.current ? 0 : 200,
      easing: Easing.bezier(0, 0, 0.2, 1),
    });
  }, []);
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
    if (!active) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        close();
        return true;
      },
    );
    return () => subscription.remove();
  }, [active, close]);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        opacity={0.54}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
        onPress={close}
        accessibilityLabel="纱罩"
        accessibilityHint="关闭"
      />
    ),
    [close],
  );
  const background = useCallback(
    (props: BottomSheetBackgroundProps) => (
      <SourceSheetBackground {...props} entrance={entrance} />
    ),
    [entrance],
  );
  const handle = useCallback(
    () => <SourceSheetHandle entrance={entrance} onClose={close} />,
    [entrance, close],
  );
  return (
    <BottomSheetModal
      ref={sheet}
      accessible={false}
      snapPoints={snapHeights ?? [height]}
      index={initialSnap}
      animatedIndex={currentSnap}
      onChange={index => {
        if (index >= 0) {
          nativeStarted.current = true;
          settled.value = true;
          // present() mounts on a later frame. A dismissal requested before
          // that mount must be delivered once the native surface exists.
          if (closeRequested.current) {
            closingNative.current = false;
            close();
          }
        }
      }}
      onAnimate={(_fromIndex, toIndex) => {
        nativeStarted.current = true;
        if (toIndex === -1) {
          closeRequested.current = true;
          if (!closingNative.current) {
            closingNative.current = true;
            if (visibleRef.current) closingRef.current?.();
          }
        } else if (closeRequested.current) {
          closingNative.current = false;
          close();
        }
      }}
      enableDynamicSizing={false}
      enablePanDownToClose
      enableOverDrag={false}
      topInset={safe.top}
      containerStyle={{ marginHorizontal: (dimensions.width - width) / 2 }}
      animationConfigs={{
        duration: reduced ? 0 : 250,
        easing: Easing.bezier(0, 0, 0.2, 1),
      }}
      backdropComponent={backdrop}
      backgroundComponent={background}
      handleComponent={handle}
      onDismiss={() => {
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
        entrance={entrance}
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="关闭"
                onPress={close}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  marginLeft: 12,
                  borderRadius: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.text + '14' : 'transparent',
                })}
              >
                <AppIcon name="close" size={24} />
              </Pressable>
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
  entrance,
  snapHeights,
  currentSnap,
  initialSnap = 0,
  settled,
  children,
}: PropsWithChildren<{
  entrance: SharedValue<number>;
  snapHeights?: number[];
  currentSnap: SharedValue<number>;
  initialSnap?: number;
  settled: SharedValue<boolean>;
}>) {
  const reduced = useReducedMotion(),
    motion = useEntranceStyle(entrance);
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
    return { flex: 0, height: Math.max(0, height - 36) };
  });
  useEffect(() => {
    entrance.value = reduced ? 1 : 0;
    const frame = requestAnimationFrame(() => {
      if (!reduced)
        entrance.value = withSpring(1, {
          mass: 1,
          stiffness: 380,
          damping: 2 * 0.8 * Math.sqrt(380),
          overshootClamping: false,
        });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimation(entrance);
    };
  }, [entrance, reduced]);
  return (
    <Animated.View style={[{ flex: 1 }, motion, contentSize]}>
      {children}
    </Animated.View>
  );
}
function SourceSheetBackground({
  style,
  entrance,
}: BottomSheetBackgroundProps & { entrance: SharedValue<number> }) {
  useThemeColors();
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
  entrance,
  onClose,
}: {
  entrance: SharedValue<number>;
  onClose: () => void;
}) {
  useThemeColors();
  const motion = useEntranceStyle(entrance);
  return (
    <Animated.View
      accessible
      accessibilityLabel="关闭"
      onAccessibilityEscape={onClose}
      style={[
        { height: 36, paddingVertical: 16, alignItems: 'center' },
        motion,
      ]}
    >
      <View
        style={{
          width: 32,
          height: 4,
          borderRadius: 2,
          backgroundColor: colors.textSecondary + '66',
        }}
      />
    </Animated.View>
  );
}
