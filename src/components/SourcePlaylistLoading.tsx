import { useEffect, useLayoutEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text as NativeText,
  View,
  useWindowDimensions,
} from 'react-native';
import Motion, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { FlutterText } from '@/components/FlutterText';
import { useSourceDialogAction, useSourceDialogRoute } from '@/components/SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  sourceDialogContentOpacity,
  sourceDialogBarrierAlpha,
} from '@/utils/source-dialog-transition';
import { measureRuleDialogText } from '@/services/source-rule-dialog-text';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
// Card inherits Material.bodyMedium (height 1.43); Source overrides only size.
const loadingLineHeight = 16 * 1.43;
/** Source _LoadingDialog Card in a KazumiDialog route. Barrier dismissal and
 * Back are separate: a non-dismissible mask still allows Back to cancel work.
 * Source root progress retains this subtree through entry/reverse/replacement. */
export function SourcePlaylistLoading({
  onCancel,
  message = 'Loading...',
  maskDismiss = false,
}: {
  onCancel: () => void;
  message?: string;
  maskDismiss?: boolean;
}) {
  useThemeColors();
  const route = useSourceDialogRoute(),
    safe = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const system = useSettingsStore(s => s.settings.useSystemFont);
  const [native, setNative] = useState<{ key: string; width: number }>();
  const key = `${message}:${system}:${fontScale}`;
  const label = !system
    ? measureRuleDialogText(
        message,
        100000,
        16 * fontScale,
        loadingLineHeight * fontScale,
        0.25 * fontScale,
        400,
      )
    : undefined;
  const intrinsic =
    label?.width ?? (native?.key === key ? native.width : undefined);
  const available = Math.max(0, width - safe.left - safe.right - 8);
  const cardWidth = Math.min(available, Math.max(48, intrinsic ?? 0) + 48);
  const textWidth = Math.min(intrinsic ?? 0, Math.max(0, cardWidth - 48));
  const fitting = intrinsic !== undefined && intrinsic <= cardWidth - 48;
  const progress = route?.progress;
  const content = useAnimatedStyle(() => ({
    opacity: progress ? sourceDialogContentOpacity(progress.value) : 1,
  }));
  const barrier = useAnimatedStyle(() => ({
    backgroundColor: `#000000${(progress ? sourceDialogBarrierAlpha(progress.value) : 138).toString(16).padStart(2, '0')}`,
  }));
  const routeId = route?.id;
  const active = route?.isCurrent ?? true;
  const requestCancel = useSourceDialogAction(() => {
    if (routeId === undefined || sourceDialogRoutes.current?.id === routeId)
      onCancel();
  });
  useLayoutEffect(
    () =>
      routeId === undefined
        ? undefined
        : sourceDialogRoutes.setClose(routeId, requestCancel),
    [routeId, requestCancel],
  );
  useEffect(() => {
    if (routeId !== undefined) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      requestCancel();
      return true;
    });
    return () => listener.remove();
  }, [requestCancel, routeId]);
  return (
    <View
      accessibilityViewIsModal={active}
      onAccessibilityEscape={active ? requestCancel : undefined}
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: safe.top,
          paddingBottom: safe.bottom,
          paddingLeft: safe.left,
          paddingRight: safe.right,
        },
      ]}
    >
      <Pressable
        testID="source-task-loading-barrier"
        accessible={maskDismiss && active}
        accessibilityRole="button"
        accessibilityLabel="关闭"
        onPress={maskDismiss && active ? requestCancel : undefined}
        style={StyleSheet.absoluteFill}
      >
        <Motion.View
          pointerEvents="none"
          testID="source-task-loading-barrier-paint"
          style={[StyleSheet.absoluteFill, barrier]}
        />
      </Pressable>
      <Motion.View
        testID="source-task-loading-card"
        style={[
          {
            width: cardWidth,
            margin: 4,
            padding: 24,
            borderRadius: 12,
            alignItems: 'center',
            backgroundColor: colors.surface,
            boxShadow: [
              {
                offsetX: 0,
                offsetY: 5,
                blurRadius: 5,
                spreadDistance: -3,
                color: '#00000033',
              },
              {
                offsetX: 0,
                offsetY: 8,
                blurRadius: 10,
                spreadDistance: 1,
                color: '#00000024',
              },
              {
                offsetX: 0,
                offsetY: 3,
                blurRadius: 14,
                spreadDistance: 2,
                color: '#0000001f',
              },
            ],
          },
          content,
          intrinsic === undefined ? { opacity: 0 } : undefined,
        ]}
      >
        <View style={{ alignItems: 'center' }}>
          <FlutterLoadingIndicator size={48} />
          <View style={{ height: 16 }} />
          <FlutterText
            variant="bodyMedium"
            intrinsic={fitting}
            style={{
              width: fitting ? Math.ceil(textWidth) : textWidth,
              fontSize: 16,
              lineHeight: loadingLineHeight,
              color: colors.text,
            }}
          >
            {message}
          </FlutterText>
        </View>
      </Motion.View>
      <NativeText
        testID="source-task-loading-measure"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        allowFontScaling={false}
        style={{
          position: 'absolute',
          width: 100000,
          opacity: 0,
          fontFamily: system ? undefined : 'MI_Sans_Regular',
          fontWeight: '400',
          fontSize: 16 * fontScale,
          lineHeight: loadingLineHeight * fontScale,
          letterSpacing: 0.25 * fontScale,
          includeFontPadding: false,
        }}
        onTextLayout={e => {
          if (!e.nativeEvent.lines.length) return;
          const w = Math.max(...e.nativeEvent.lines.map(line => line.width));
          setNative(old =>
            old?.key === key && old.width === w ? old : { key, width: w },
          );
        }}
      >
        {message}
      </NativeText>
    </View>
  );
}
